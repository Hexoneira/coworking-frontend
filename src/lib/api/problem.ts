import type { components } from "./schema";

export type Problem = components["schemas"]["Problem"];
export type ValidationError = components["schemas"]["ValidationError"];

export class ApiProblemError extends Error implements Problem {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail: string;
  readonly instance: string;
  readonly code: string;
  readonly requestId: string;
  readonly errors: ValidationError[];
  readonly idempotentReplay: boolean;

  constructor(problem: Problem, options?: { idempotentReplay?: boolean }) {
    super(problem.detail || problem.title);
    this.name = "ApiProblemError";
    this.type = problem.type;
    this.title = problem.title;
    this.status = problem.status;
    this.detail = problem.detail;
    this.instance = problem.instance;
    this.code = problem.code;
    this.requestId = problem.requestId;
    this.errors = problem.errors;
    this.idempotentReplay = options?.idempotentReplay ?? false;
  }
}

export function isProblemContentType(contentType: string | null): boolean {
  if (!contentType) return false;
  return contentType.toLowerCase().includes("application/problem+json");
}

function isValidationError(item: unknown): item is ValidationError {
  if (typeof item !== "object" || item === null) return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.field === "string" && typeof candidate.message === "string"
  );
}

function normalizeErrors(raw: unknown): ValidationError[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isValidationError);
}

export async function parseProblemResponse(
  response: Response,
  fallback: { instance: string; requestId: string },
): Promise<ApiProblemError> {
  const headerRequestId =
    response.headers.get("X-Request-Id")?.trim() || fallback.requestId;
  const idempotentReplay =
    response.headers.get("Idempotent-Replay")?.trim().toLowerCase() === "true";
  const contentType = response.headers.get("Content-Type");

  if (isProblemContentType(contentType)) {
    try {
      const payload = (await response.json()) as Record<string, unknown>;
      const status = response.status;
      const code =
        typeof payload.code === "string" && payload.code.length > 0
          ? payload.code
          : "HTTP_ERROR";
      const title =
        typeof payload.title === "string" && payload.title.length > 0
          ? payload.title
          : response.statusText || "Error en la solicitud";
      const detail =
        typeof payload.detail === "string" && payload.detail.length > 0
          ? payload.detail
          : title;
      const type =
        typeof payload.type === "string" && payload.type.length > 0
          ? payload.type
          : "about:blank";
      const instance =
        typeof payload.instance === "string" && payload.instance.length > 0
          ? payload.instance
          : fallback.instance;
      const requestId =
        typeof payload.requestId === "string" && payload.requestId.length > 0
          ? payload.requestId
          : headerRequestId;

      return new ApiProblemError(
        {
          type,
          title,
          status,
          detail,
          instance,
          code,
          requestId,
          errors: normalizeErrors(payload.errors),
        },
        { idempotentReplay },
      );
    } catch {
      void 0;
    }
  }

  const title = response.statusText || "Error en la solicitud";
  return new ApiProblemError(
    {
      type: "about:blank",
      title,
      status: response.status,
      detail: title,
      instance: fallback.instance,
      code: "HTTP_ERROR",
      requestId: headerRequestId,
      errors: [],
    },
    { idempotentReplay },
  );
}
