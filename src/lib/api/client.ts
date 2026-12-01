import {
  IdempotencyKeyManager,
  generateRequestId,
  isRetryableHttpStatus,
} from "./idempotency";
import { ApiProblemError, parseProblemResponse } from "./problem";
import type { paths } from "./schema";

export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";

type PathItem<P extends keyof paths> = paths[P];

type OperationOf<P extends keyof paths, M extends HttpMethod> =
  M extends keyof PathItem<P> ? Exclude<PathItem<P>[M], undefined> : never;

export type PathsForMethod<M extends HttpMethod> = {
  [P in keyof paths]: [OperationOf<P, M>] extends [never] ? never : P;
}[keyof paths];

type OperationPathParams<Op> = Op extends {
  parameters: { path?: infer P };
}
  ? Exclude<P, undefined>
  : never;

type OperationQueryParams<Op> = Op extends {
  parameters: { query?: infer Q };
}
  ? Exclude<Q, undefined>
  : never;

type OperationRequestBody<Op> = Op extends {
  requestBody: { content: { "application/json": infer B } };
}
  ? B
  : Op extends {
        requestBody?: { content: { "application/json": infer B } };
      }
    ? B | undefined
    : never;

type SuccessStatus = 200 | 201 | 202 | 204;

type ExtractJsonResponse<R> = R extends {
  content: { "application/json": infer T };
}
  ? T
  : R extends { content?: never }
    ? void
    : void;

export type OperationResponse<Op> = Op extends {
  responses: infer Responses;
}
  ? {
      [S in keyof Responses]: S extends SuccessStatus
        ? ExtractJsonResponse<Responses[S]>
        : never;
    }[keyof Responses]
  : void;

type OptionalField<K extends string, V> = [V] extends [never]
  ? unknown
  : undefined extends V
    ? { [Key in K]?: Exclude<V, undefined> }
    : { [Key in K]: V };

export type ApiRequestOptions<
  P extends PathsForMethod<M>,
  M extends HttpMethod,
> = {
  headers?: HeadersInit;
  signal?: AbortSignal;
  requestId?: string;
  csrfToken?: string;
  skipCsrf?: boolean;
  idempotencyKey?: string;
  idempotencyOperation?: string;
} & OptionalField<"params", OperationPathParams<OperationOf<P, M>>> &
  OptionalField<"query", OperationQueryParams<OperationOf<P, M>>> &
  OptionalField<"body", OperationRequestBody<OperationOf<P, M>>>;

type HasRequiredKey<T> = {
  [K in keyof T]-?: undefined extends T[K] ? never : K;
}[keyof T];

export type RequestArgs<
  P extends PathsForMethod<M>,
  M extends HttpMethod,
> = [HasRequiredKey<ApiRequestOptions<P, M>>] extends [never]
  ? [options?: ApiRequestOptions<P, M>]
  : [options: ApiRequestOptions<P, M>];

export interface ApiResponseMeta<T> {
  data: T;
  status: number;
  requestId: string;
  idempotentReplay: boolean;
}

export interface ApiClientConfig {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  csrfCookieName?: string;
  getCsrfToken?: () => string | null | undefined;
}

const UNSAFE_METHODS = new Set<string>(["POST", "PUT", "PATCH", "DELETE"]);
const CSRF_EXEMPT_PATHS = new Set<string>(["/auth/login"]);
const IDEMPOTENT_OPERATIONS = new Set<string>([
  "POST /users",
  "POST /groups",
  "POST /spaces",
  "POST /reservations",
  "POST /groups/{groupId}/objects",
  "POST /loans",
  "POST /loans/{loanId}/return",
  "POST /invitations",
  "POST /incidents",
  "POST /access-events/scan",
  "POST /access-events/manual",
]);

function readCookieFromDocument(name: string): string | null {
  if (typeof document === "undefined" || !document.cookie) {
    return null;
  }
  const encodedName = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(encodedName)) {
      return decodeURIComponent(trimmed.slice(encodedName.length));
    }
  }
  return null;
}

function buildUrl(
  baseUrl: string,
  pathTemplate: string,
  params?: Record<string, unknown>,
  query?: Record<string, unknown>,
): string {
  const resolvedPath = pathTemplate.replace(
    /\{([^}]+)\}/g,
    (_match, key: string) => {
      const value = params?.[key];
      if (value === undefined || value === null) {
        throw new Error(`Falta el parámetro de ruta "${key}" para ${pathTemplate}`);
      }
      return encodeURIComponent(String(value));
    },
  );

  const normalizedBase = baseUrl.endsWith("/")
    ? baseUrl.slice(0, -1)
    : baseUrl;
  const searchParams = new URLSearchParams();

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) {
        for (const item of value) {
          if (item !== undefined && item !== null) {
            searchParams.append(key, String(item));
          }
        }
      } else {
        searchParams.set(key, String(value));
      }
    }
  }

  const queryString = searchParams.toString();
  return queryString
    ? `${normalizedBase}${resolvedPath}?${queryString}`
    : `${normalizedBase}${resolvedPath}`;
}

export function createApiClient(config: ApiClientConfig = {}) {
  const baseUrl = config.baseUrl ?? "/api/v1";
  const fetchFn = config.fetchImpl ?? globalThis.fetch;
  const csrfCookieName = config.csrfCookieName ?? "csrf_token";
  const idempotency = new IdempotencyKeyManager();
  let memoryCsrfToken: string | null = null;

  function setCsrfToken(token: string | null): void {
    memoryCsrfToken = token;
  }

  function getCsrfToken(): string | null {
    return (
      config.getCsrfToken?.() ??
      readCookieFromDocument(csrfCookieName) ??
      memoryCsrfToken
    );
  }

  function clearSessionState(): void {
    memoryCsrfToken = null;
    idempotency.clear();
  }

  async function requestWithMeta<
    P extends PathsForMethod<M>,
    M extends HttpMethod,
  >(
    method: M,
    path: P,
    ...[options]: RequestArgs<P, M>
  ): Promise<ApiResponseMeta<OperationResponse<OperationOf<P, M>>>> {
    const rawOptions = (options ?? {}) as Record<string, unknown>;
    const params = rawOptions.params as Record<string, unknown> | undefined;
    const query = rawOptions.query as Record<string, unknown> | undefined;
    const body = rawOptions.body;
    const operationKey = rawOptions.idempotencyOperation as string | undefined;

    const url = buildUrl(baseUrl, String(path), params, query);
    const upperMethod = method.toUpperCase();
    const requestId =
      (rawOptions.requestId as string | undefined) ?? generateRequestId();

    const headers = new Headers(rawOptions.headers as HeadersInit | undefined);
    headers.set("Accept", "application/json, application/problem+json");
    headers.set("X-Request-Id", requestId);

    const hasAuthorizationHeader = headers.has("Authorization");
    const isGuestPassRequest =
      hasAuthorizationHeader && String(path).startsWith("/guest-pass");
    const skipCsrf =
      Boolean(rawOptions.skipCsrf) ||
      CSRF_EXEMPT_PATHS.has(String(path)) ||
      isGuestPassRequest;

    if (UNSAFE_METHODS.has(upperMethod) && !skipCsrf) {
      const csrf =
        (rawOptions.csrfToken as string | undefined) ?? getCsrfToken();
      if (!csrf) {
        throw new Error("No hay un token CSRF disponible para esta operación.");
      }
      headers.set("X-CSRF-Token", csrf);
    }

    const explicitIdempotencyKey = rawOptions.idempotencyKey as
      | string
      | undefined;
    const requiresIdempotency = IDEMPOTENT_OPERATIONS.has(
      `${upperMethod} ${String(path)}`,
    );
    if (requiresIdempotency && !explicitIdempotencyKey && !operationKey) {
      throw new Error(
        "Esta operación requiere idempotencyOperation o idempotencyKey.",
      );
    }
    if (explicitIdempotencyKey) {
      headers.set("Idempotency-Key", explicitIdempotencyKey);
    } else if (operationKey) {
      headers.set("Idempotency-Key", idempotency.acquire(operationKey));
    }

    let serializedBody: string | undefined;
    if (body !== undefined) {
      if (!headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      serializedBody = JSON.stringify(body);
    }

    let response: Response;
    try {
      response = await fetchFn(url, {
        method: upperMethod,
        credentials: "same-origin",
        cache: "no-store",
        headers,
        body: serializedBody,
        signal: rawOptions.signal as AbortSignal | undefined,
      });
    } catch (error) {
      if (operationKey) {
        idempotency.resolve(operationKey, "retryable");
      }
      throw error;
    }

    const responseRequestId =
      response.headers.get("X-Request-Id")?.trim() || requestId;
    const idempotentReplay =
      response.headers.get("Idempotent-Replay")?.trim().toLowerCase() ===
      "true";

    if (!response.ok) {
      if (operationKey) {
        idempotency.resolve(
          operationKey,
          isRetryableHttpStatus(response.status) ? "retryable" : "settled",
        );
      }
      throw await parseProblemResponse(response, {
        instance: url,
        requestId: responseRequestId,
      });
    }

    if (operationKey) {
      idempotency.resolve(operationKey, "settled");
    }

    if (response.status === 204) {
      return {
        data: undefined as OperationResponse<OperationOf<P, M>>,
        status: response.status,
        requestId: responseRequestId,
        idempotentReplay,
      };
    }

    const text = await response.text();
    const data = (text ? JSON.parse(text) : undefined) as OperationResponse<
      OperationOf<P, M>
    >;

    if (
      typeof data === "object" &&
      data !== null &&
      "csrfToken" in data &&
      typeof (data as { csrfToken?: unknown }).csrfToken === "string"
    ) {
      memoryCsrfToken = (data as { csrfToken: string }).csrfToken;
    }

    return {
      data,
      status: response.status,
      requestId: responseRequestId,
      idempotentReplay,
    };
  }

  async function request<
    P extends PathsForMethod<M>,
    M extends HttpMethod,
  >(
    method: M,
    path: P,
    ...args: RequestArgs<P, M>
  ): Promise<OperationResponse<OperationOf<P, M>>> {
    const result = await requestWithMeta(method, path, ...args);
    return result.data;
  }

  return {
    request,
    requestWithMeta,
    get: <P extends PathsForMethod<"get">>(
      path: P,
      ...args: RequestArgs<P, "get">
    ) => request("get", path, ...args),
    post: <P extends PathsForMethod<"post">>(
      path: P,
      ...args: RequestArgs<P, "post">
    ) => request("post", path, ...args),
    put: <P extends PathsForMethod<"put">>(
      path: P,
      ...args: RequestArgs<P, "put">
    ) => request("put", path, ...args),
    patch: <P extends PathsForMethod<"patch">>(
      path: P,
      ...args: RequestArgs<P, "patch">
    ) => request("patch", path, ...args),
    del: <P extends PathsForMethod<"delete">>(
      path: P,
      ...args: RequestArgs<P, "delete">
    ) => request("delete", path, ...args),
    setCsrfToken,
    getCsrfToken,
    clearSessionState,
    idempotency,
  };
}

export const apiClient = createApiClient();
export { ApiProblemError };
