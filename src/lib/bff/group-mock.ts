import type { AllowedAuthPath, AllowedMethod, RouteParams } from "./allowlist";
import { createProblem, problemJsonResponse } from "./problem-response";
import { getMockSession } from "./auth-mock";
import {
  createGroup,
  createMembership,
  getGroup,
  getMembership,
  getMembershipHistory,
  getUser,
  listAdministrators,
  listGroups,
  listMemberships,
  listUsers,
  updateGroup,
  updateMembership,
  updateUser,
  type Membership,
  type User,
} from "./group-store";
import type { components } from "@/lib/api/schema";

type GroupRoute = {
  path: AllowedAuthPath;
  method: AllowedMethod;
  params: RouteParams;
};

function jsonNoStore(body: unknown, status: number, requestId: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Request-Id": requestId,
    },
  });
}

function paginate<T>(items: T[], url: URL): { items: T[]; page: number; pageSize: number; totalItems: number; totalPages: number } {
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

function isGlobalAdmin(actor: NonNullable<ReturnType<typeof getMockSession>>): boolean {
  return actor.user.globalRole === "GLOBAL_ADMIN";
}

function isGroupAdmin(actor: NonNullable<ReturnType<typeof getMockSession>>, groupId: string): boolean {
  return actor.memberships.some(
    (membership) => membership.groupId === groupId && membership.groupRole === "GROUP_ADMIN" && membership.status === "ACTIVE",
  );
}

function canManageGroup(actor: NonNullable<ReturnType<typeof getMockSession>>, groupId: string): boolean {
  return isGlobalAdmin(actor) || isGroupAdmin(actor, groupId);
}

function isStaff(actor: NonNullable<ReturnType<typeof getMockSession>>): boolean {
  return isGlobalAdmin(actor) || actor.user.globalRole === "SUPERVISOR" || actor.user.globalRole === "AUDITOR";
}

function isGroupMember(actor: NonNullable<ReturnType<typeof getMockSession>>, groupId: string): boolean {
  return actor.memberships.some((membership) => membership.groupId === groupId && membership.status === "ACTIVE");
}

function problem(status: number, code: string, title: string, instance: string, requestId: string): Response {
  return problemJsonResponse(
    createProblem({
      status,
      code,
      title,
      detail: title,
      instance,
      requestId,
    }),
  );
}

function handleKnownError(error: unknown, instance: string, requestId: string): Response {
  const code = error instanceof Error ? error.message : "INTERNAL_ERROR";
  const definitions: Record<string, { status: number; title: string }> = {
    GROUP_NOT_FOUND: { status: 404, title: "Grupo no encontrado" },
    USER_NOT_FOUND: { status: 404, title: "Usuario no encontrado" },
    INITIAL_ADMIN_NOT_FOUND: { status: 404, title: "Administrador inicial no encontrado" },
    MULTIPLE_ACTIVE_MEMBERSHIPS: { status: 409, title: "El usuario ya tiene una membresía activa" },
    GROUP_ADMIN_LIMIT_EXCEEDED: { status: 409, title: "El grupo ya tiene dos administradores" },
    LAST_GROUP_ADMIN_REQUIRED: { status: 409, title: "No se puede retirar al último administrador" },
    GROUP_INACTIVE: { status: 409, title: "El grupo está inactivo" },
  };
  const definition = definitions[code] ?? { status: 500, title: "No fue posible completar la operación" };
  return problem(definition.status, code, definition.title, instance, requestId);
}

function parseBody(request: Request): Promise<Record<string, unknown>> {
  return request.json().catch(() => ({})) as Promise<Record<string, unknown>>;
}

export async function handleGroupMock(params: {
  request: Request;
  route: GroupRoute;
  requestId: string;
}): Promise<Response> {
  const { request, route, requestId } = params;
  const instance = `/api/v1${route.path}`;
  const actor = getMockSession(request.headers.get("cookie"));

  if (!actor) {
    return problem(401, "SESSION_EXPIRED", "Sesión no válida o expirada", instance, requestId);
  }

  if (actor.requiresPasswordChange) {
    return problem(403, "PASSWORD_CHANGE_REQUIRED", "Debes actualizar tu contraseña temporal antes de continuar", instance, requestId);
  }

  if (route.method !== "GET" && request.headers.get("x-csrf-token") !== actor.csrfToken) {
    return problem(403, "CSRF_VALIDATION_FAILED", "Token CSRF ausente o inválido", instance, requestId);
  }

  const url = new URL(request.url);

  try {
    if (route.path === "/users" && route.method === "GET") {
      if (!isStaff(actor)) return problem(403, "PERMISSION_DENIED", "No tienes permiso para consultar usuarios", instance, requestId);
      const items = listUsers({
        query: url.searchParams.get("query") ?? undefined,
        role: url.searchParams.get("role") as User["globalRole"] | undefined,
        groupId: url.searchParams.get("groupId") ?? undefined,
        active: url.searchParams.has("active") ? url.searchParams.get("active") === "true" : undefined,
      });
      return jsonNoStore(paginate(items, url), 200, requestId);
    }

    if (route.path === "/users" && route.method === "POST") {
      return problem(403, "PERMISSION_DENIED", "La creación de usuarios se habilita en el siguiente corte", instance, requestId);
    }

    if (route.path === "/users/{userId}" && route.method === "GET") {
      const userId = route.params.userId ?? "";
      if (!isStaff(actor) && actor.user.id !== userId) {
        return problem(403, "PERMISSION_DENIED", "Solo puedes consultar tu propio usuario", instance, requestId);
      }
      const user = getUser(userId);
      if (!user) return problem(404, "NOT_FOUND", "Usuario no encontrado", instance, requestId);
      return jsonNoStore(user, 200, requestId);
    }

    if (route.path === "/users/{userId}" && route.method === "PATCH") {
      if (!isGlobalAdmin(actor)) return problem(403, "PERMISSION_DENIED", "Solo administración global puede editar usuarios", instance, requestId);
      const user = updateUser(route.params.userId ?? "", await parseBody(request));
      if (!user) return problem(404, "NOT_FOUND", "Usuario no encontrado", instance, requestId);
      return jsonNoStore(user, 200, requestId);
    }

    if (route.path === "/groups" && route.method === "GET") {
      return jsonNoStore(paginate(listGroups(isStaff(actor) && url.searchParams.get("includeInactive") === "true"), url), 200, requestId);
    }

    if (route.path === "/groups" && route.method === "POST") {
      if (!isGlobalAdmin(actor)) return problem(403, "PERMISSION_DENIED", "Solo administración global puede crear grupos", instance, requestId);
      const body = await parseBody(request);
      const group = createGroup(body as components["schemas"]["CreateGroupRequest"]);
      return jsonNoStore(group, 201, requestId);
    }

    if (route.path === "/groups/{groupId}" && route.method === "GET") {
      const group = getGroup(route.params.groupId ?? "");
      if (!group) return problem(404, "NOT_FOUND", "Grupo no encontrado", instance, requestId);
      return jsonNoStore(group, 200, requestId);
    }

    if (route.path === "/groups/{groupId}" && route.method === "PATCH") {
      if (!isGlobalAdmin(actor)) return problem(403, "PERMISSION_DENIED", "Solo administración global puede editar grupos", instance, requestId);
      const group = updateGroup(route.params.groupId ?? "", await parseBody(request));
      if (!group) return problem(404, "NOT_FOUND", "Grupo no encontrado", instance, requestId);
      return jsonNoStore(group, 200, requestId);
    }

    if (route.path === "/groups/{groupId}/administrators") {
      const groupId = route.params.groupId ?? "";
      if (!isStaff(actor) && !isGroupMember(actor, groupId)) {
        return problem(403, "PERMISSION_DENIED", "No eres miembro del grupo ni staff", instance, requestId);
      }
      const administrators = listAdministrators(groupId, url.searchParams.get("at") ?? undefined);
      if (!administrators) return problem(404, "NOT_FOUND", "Grupo no encontrado", instance, requestId);
      return jsonNoStore(administrators, 200, requestId);
    }

    if (route.path === "/groups/{groupId}/memberships" && route.method === "GET") {
      const groupId = route.params.groupId ?? "";
      if (!canManageGroup(actor, groupId) && !isStaff(actor)) {
        return problem(403, "PERMISSION_DENIED", "No eres administrador del grupo ni staff", instance, requestId);
      }
      const memberships = listMemberships(groupId, url.searchParams.get("status") as Membership["status"] | undefined);
      if (!memberships) return problem(404, "NOT_FOUND", "Grupo no encontrado", instance, requestId);
      return jsonNoStore(paginate(memberships, url), 200, requestId);
    }

    if (route.path === "/groups/{groupId}/memberships" && route.method === "POST") {
      const groupId = route.params.groupId ?? "";
      if (!canManageGroup(actor, groupId)) {
        return problem(403, "PERMISSION_DENIED", "No eres administrador del grupo ni global", instance, requestId);
      }
      const body = await parseBody(request);
      const membership = createMembership(groupId, body as components["schemas"]["CreateMembershipRequest"]);
      return jsonNoStore(membership, 201, requestId);
    }

    if (route.path === "/groups/{groupId}/memberships/{userId}" && route.method === "GET") {
      const groupId = route.params.groupId ?? "";
      const userId = route.params.userId ?? "";
      if (!canManageGroup(actor, groupId) && !isStaff(actor) && actor.user.id !== userId) {
        return problem(403, "PERMISSION_DENIED", "Solo puedes consultar tu propia membresía", instance, requestId);
      }
      const membership = getMembership(groupId, userId);
      if (!membership) return problem(404, "NOT_FOUND", "Membresía no encontrada", instance, requestId);
      return jsonNoStore(membership, 200, requestId);
    }

    if (route.path === "/groups/{groupId}/memberships/{userId}" && route.method === "PATCH") {
      const groupId = route.params.groupId ?? "";
      if (!canManageGroup(actor, groupId)) {
        return problem(403, "PERMISSION_DENIED", "No eres administrador del grupo ni global", instance, requestId);
      }
      const body = await parseBody(request);
      const membership = updateMembership(groupId, route.params.userId ?? "", body as components["schemas"]["UpdateMembershipRequest"]);
      if (!membership) return problem(404, "NOT_FOUND", "Membresía no encontrada", instance, requestId);
      return jsonNoStore(membership, 200, requestId);
    }

    if (route.path === "/groups/{groupId}/memberships/{userId}/history") {
      const groupId = route.params.groupId ?? "";
      const userId = route.params.userId ?? "";
      if (!canManageGroup(actor, groupId) && !isStaff(actor) && actor.user.id !== userId) {
        return problem(403, "PERMISSION_DENIED", "Solo puedes consultar tu propio historial", instance, requestId);
      }
      const history = getMembershipHistory(groupId, userId);
      if (!history) return problem(404, "NOT_FOUND", "Membresía no encontrada", instance, requestId);
      return jsonNoStore(history, 200, requestId);
    }

    return problem(404, "NOT_FOUND", "Endpoint no habilitado", instance, requestId);
  } catch (error) {
    return handleKnownError(error, instance, requestId);
  }
}
