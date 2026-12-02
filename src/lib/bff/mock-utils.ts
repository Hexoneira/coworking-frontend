import type { AllowedAuthPath, AllowedMethod, RouteParams } from "./allowlist";
import { getMockSession } from "./auth-mock";
import { createProblem, problemJsonResponse } from "./problem-response";

export type MockRoute = {
  path: AllowedAuthPath;
  method: AllowedMethod;
  params: RouteParams;
};

export type MockActor = NonNullable<ReturnType<typeof getMockSession>>;

export interface MockPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export function jsonNoStore(
  body: unknown,
  status: number,
  requestId: string,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Request-Id": requestId,
      ...extraHeaders,
    },
  });
}

export function paginate<T>(items: T[], url: URL): MockPage<T> {
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get("pageSize") ?? "20", 10) || 20));
  const totalItems = items.length;
  const totalPages = Math.ceil(totalItems / pageSize);
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page,
    pageSize,
    totalItems,
    totalPages,
  };
}

export function problem(
  status: number,
  code: string,
  title: string,
  instance: string,
  requestId: string,
  errors?: Parameters<typeof createProblem>[0]["errors"],
): Response {
  return problemJsonResponse(
    createProblem({ status, code, title, detail: title, instance, requestId, errors }),
  );
}

export function handleMockError(
  error: unknown,
  instance: string,
  requestId: string,
  definitions: Record<string, { status: number; title: string }> = {},
): Response {
  const code = error instanceof Error ? error.message : "INTERNAL_ERROR";
  const common: Record<string, { status: number; title: string }> = {
    GROUP_NOT_FOUND: { status: 404, title: "Grupo no encontrado" },
    USER_NOT_FOUND: { status: 404, title: "Usuario no encontrado" },
    INITIAL_ADMIN_NOT_FOUND: { status: 404, title: "Administrador inicial no encontrado" },
    MULTIPLE_ACTIVE_MEMBERSHIPS: { status: 409, title: "El usuario ya tiene una membresía activa" },
    GROUP_ADMIN_LIMIT_EXCEEDED: { status: 409, title: "El grupo ya tiene dos administradores" },
    LAST_GROUP_ADMIN_REQUIRED: { status: 409, title: "No se puede retirar al último administrador" },
    GROUP_INACTIVE: { status: 409, title: "El grupo está inactivo" },
    VALIDATION_ERROR: { status: 422, title: "Revisa los datos enviados" },
    IDEMPOTENCY_KEY_REQUIRED: { status: 400, title: "La operación requiere Idempotency-Key" },
    IDEMPOTENCY_CONFLICT: { status: 409, title: "La clave de idempotencia ya fue usada con otro cuerpo" },
  };
  const definition = definitions[code] ?? common[code] ?? {
    status: 500,
    title: "No fue posible completar la operación",
  };
  return problem(definition.status, code, definition.title, instance, requestId);
}

export function emptyNoStore(
  status: number,
  requestId: string,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(null, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Request-Id": requestId,
      ...extraHeaders,
    },
  });
}

export function parseBody(request: Request): Promise<Record<string, unknown>> {
  return request.json().catch(() => ({})) as Promise<Record<string, unknown>>;
}

export function requireMockActor(request: Request, route: MockRoute, requestId: string): MockActor | Response {
  const instance = `/api/v1${route.path}`;
  const actor = getMockSession(request.headers.get("cookie"));
  if (!actor) return problem(401, "SESSION_EXPIRED", "Sesión no válida o expirada", instance, requestId);
  if (actor.requiresPasswordChange) {
    return problem(403, "PASSWORD_CHANGE_REQUIRED", "Debes actualizar tu contraseña temporal antes de continuar", instance, requestId);
  }
  if (route.method !== "GET" && request.headers.get("x-csrf-token") !== actor.csrfToken) {
    return problem(403, "CSRF_VALIDATION_FAILED", "Token CSRF ausente o inválido", instance, requestId);
  }
  return actor;
}

export function isGlobalAdmin(actor: MockActor): boolean {
  return actor.user.globalRole === "GLOBAL_ADMIN";
}

export function isStaff(actor: MockActor): boolean {
  return isGlobalAdmin(actor) || actor.user.globalRole === "SUPERVISOR" || actor.user.globalRole === "AUDITOR";
}

export function isGroupAdmin(actor: MockActor, groupId: string): boolean {
  return actor.memberships.some(
    (membership) => membership.groupId === groupId && membership.groupRole === "GROUP_ADMIN" && membership.status === "ACTIVE",
  );
}

export function canManageGroup(actor: MockActor, groupId: string): boolean {
  return isGlobalAdmin(actor) || isGroupAdmin(actor, groupId);
}

export function isGroupMember(actor: MockActor, groupId: string): boolean {
  return actor.memberships.some((membership) => membership.groupId === groupId && membership.status === "ACTIVE");
}
