import { resolveRoutePath, type AllowedAuthPath, type AllowedMethod, type RouteParams } from "./allowlist";
import type { RuntimeApiConfig } from "./config";
import { createProblem, problemJsonResponse } from "./problem-response";

const SAFE_FORWARD_REQUEST_HEADERS = [
  "accept",
  "cookie",
  "x-csrf-token",
  "idempotency-key",
  "origin",
  "referer",
  "user-agent",
] as const;

const HOP_BY_HOP_RESPONSE_HEADERS = new Set([
  "authorization",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailers",
  "transfer-encoding",
  "upgrade",
  "content-length",
  "content-encoding",
  "set-cookie",
  "cache-control",
]);

function extractSetCookies(headers: Headers): string[] {
  if (typeof headers.getSetCookie === "function") {
    const cookies = headers.getSetCookie();
    if (cookies.length > 0) return cookies;
  }
  const single = headers.get("set-cookie");
  return single ? [single] : [];
}

function getConnectionHeaderTokens(headers: Headers): Set<string> {
  const connection = headers.get("connection");
  if (!connection) return new Set();
  return new Set(
    connection
      .split(",")
      .map((token) => token.trim().toLowerCase())
      .filter(Boolean),
  );
}

function buildUpstreamHeaders(
  request: Request,
  requestId: string,
  allowGuestPassBearer: boolean,
): Headers {
  const connectionTokens = getConnectionHeaderTokens(request.headers);
  const upstreamHeaders = new Headers();

  for (const headerName of SAFE_FORWARD_REQUEST_HEADERS) {
    if (connectionTokens.has(headerName)) continue;
    const value = request.headers.get(headerName);
    if (value !== null && value !== "") {
      upstreamHeaders.set(headerName, value);
    }
  }

  if (allowGuestPassBearer) {
    const authorization = request.headers.get("authorization");
    if (authorization?.startsWith("Bearer ")) {
      upstreamHeaders.set("Authorization", authorization);
    }
  }

  upstreamHeaders.set("X-Request-Id", requestId);
  return upstreamHeaders;
}

export async function forwardAuthToUpstream(params: {
  request: Request;
  route: { path: AllowedAuthPath; method: AllowedMethod; params: RouteParams };
  config: Extract<RuntimeApiConfig, { mode: "proxy" }>;
  requestId: string;
  fetchImpl?: typeof fetch;
}): Promise<Response> {
  const { request, route, config, requestId } = params;
  const fetchFn = params.fetchImpl ?? globalThis.fetch;

  const upstreamPath = route.path.startsWith("/health/")
    ? resolveRoutePath(route)
    : `/api/v1${resolveRoutePath(route)}`;
  const targetUrl = new URL(
    `${config.upstreamBasePath}${upstreamPath}`,
    config.upstreamOrigin,
  );
  new URL(request.url).searchParams.forEach((value, key) => {
    targetUrl.searchParams.append(key, value);
  });
  if (targetUrl.origin !== config.upstreamOrigin) {
    return problemJsonResponse(
      createProblem({
        status: 400,
        code: "INVALID_PATH",
        title: "Ruta inválida",
        detail: "La ruta solicitada no es válida.",
        instance: `/api/v1${route.path}`,
        requestId,
      }),
    );
  }

  const upstreamHeaders = buildUpstreamHeaders(
    request,
    requestId,
    route.path === "/guest-pass" || route.path === "/guest-pass/access-credential",
  );

  let body: ArrayBuffer | undefined;
  if (route.method === "POST" || route.method === "PATCH") {
    const contentType = request.headers.get("content-type");
    if (contentType) {
      upstreamHeaders.set("Content-Type", contentType);
    }
    const rawBody = await request.arrayBuffer();
    if (rawBody.byteLength > 0) {
      body = rawBody;
    }
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetchFn(targetUrl.toString(), {
      method: route.method,
      headers: upstreamHeaders,
      body,
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    return problemJsonResponse(
      createProblem({
        status: 503,
        code: "UPSTREAM_UNAVAILABLE",
        title: "Servicio de autenticación no disponible",
        detail: "No fue posible comunicarse con el servicio backend.",
        instance: `/api/v1${route.path}`,
        requestId,
      }),
    );
  }

  const upstreamConnectionTokens = getConnectionHeaderTokens(
    upstreamResponse.headers,
  );
  const responseHeaders = new Headers();

  upstreamResponse.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (
      HOP_BY_HOP_RESPONSE_HEADERS.has(lower) ||
      upstreamConnectionTokens.has(lower)
    ) {
      return;
    }
    responseHeaders.append(key, value);
  });

  for (const setCookie of extractSetCookies(upstreamResponse.headers)) {
    responseHeaders.append("Set-Cookie", setCookie);
  }

  responseHeaders.set("Cache-Control", "no-store");
  if (!responseHeaders.has("X-Request-Id")) {
    responseHeaders.set("X-Request-Id", requestId);
  }

  if (upstreamResponse.status === 204 || upstreamResponse.status === 304) {
    return new Response(null, {
      status: upstreamResponse.status,
      headers: responseHeaders,
    });
  }

  const responseBody = await upstreamResponse.arrayBuffer();
  return new Response(responseBody, {
    status: upstreamResponse.status,
    headers: responseHeaders,
  });
}
