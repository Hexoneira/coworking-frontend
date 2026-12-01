import {
  createGroup,
  createMembership,
  createUser,
  deactivateUser,
  getGroup,
  getMembership,
  getMembershipHistory,
  getUser,
  listAdministrators,
  listGroups,
  listMemberships,
  listUsers,
  reactivateUser,
  resetUserPassword,
  updateGroup,
  updateMembership,
  updateUser,
  type Membership,
  type User,
} from "./group-store";
import { revokeUserSessions } from "./auth-mock";
import type { components } from "@/lib/api/schema";
import {
  jsonNoStore,
  paginate,
  problem,
  handleMockError,
  parseBody,
  requireMockActor,
  isGlobalAdmin,
  isStaff,
  canManageGroup,
  isGroupMember,
  emptyNoStore,
  type MockActor,
  type MockRoute,
} from "./mock-utils";
import { readMockIdempotency, writeMockIdempotency } from "./mock-idempotency";

type GroupRoute = MockRoute;

export async function handleGroupMock(params: {
  request: Request;
  route: GroupRoute;
  requestId: string;
}): Promise<Response> {
  const { request, route, requestId } = params;
  const instance = `/api/v1${route.path}`;

  const actorOrResponse = requireMockActor(request, route, requestId);
  if (actorOrResponse instanceof Response) return actorOrResponse;
  const actor: MockActor = actorOrResponse;

  const url = new URL(request.url);
  const idempotencyKey = request.headers.get("idempotency-key");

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
      if (!isGlobalAdmin(actor)) return problem(403, "PERMISSION_DENIED", "Solo administración global puede crear usuarios", instance, requestId);
      const body = await parseBody(request);
      const existing = readMockIdempotency({ actorId: actor.user.id, operation: "createUser", key: idempotencyKey ?? null, body });
      if (existing) return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      const user = createUser(body as components["schemas"]["CreateUserRequest"]);
      writeMockIdempotency({ actorId: actor.user.id, operation: "createUser", key: idempotencyKey ?? "", requestBody: body, body: user, status: 201 });
      return jsonNoStore(user, 201, requestId);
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
      const body = await parseBody(request);
      const user = updateUser(route.params.userId ?? "", body);
      if (!user) return problem(404, "NOT_FOUND", "Usuario no encontrado", instance, requestId);
      return jsonNoStore(user, 200, requestId);
    }

    if (route.path === "/users/{userId}/deactivate" && route.method === "POST") {
      if (!isGlobalAdmin(actor)) return problem(403, "PERMISSION_DENIED", "Solo administración global puede desactivar usuarios", instance, requestId);
      const userId = route.params.userId ?? "";
      const user = deactivateUser(userId);
      if (!user) return problem(404, "NOT_FOUND", "Usuario no encontrado", instance, requestId);
      revokeUserSessions(userId);
      return emptyNoStore(204, requestId);
    }

    if (route.path === "/users/{userId}/reactivate" && route.method === "POST") {
      if (!isGlobalAdmin(actor)) return problem(403, "PERMISSION_DENIED", "Solo administración global puede reactivar usuarios", instance, requestId);
      const user = reactivateUser(route.params.userId ?? "");
      if (!user) return problem(404, "NOT_FOUND", "Usuario no encontrado", instance, requestId);
      return emptyNoStore(204, requestId);
    }

    if (route.path === "/users/{userId}/password-reset" && route.method === "POST") {
      if (!isGlobalAdmin(actor)) return problem(403, "PERMISSION_DENIED", "Solo administración global puede restablecer contraseñas", instance, requestId);
      const userId = route.params.userId ?? "";
      const user = getUser(userId);
      if (!user) return problem(404, "NOT_FOUND", "Usuario no encontrado", instance, requestId);
      resetUserPassword(userId);
      revokeUserSessions(userId);
      return emptyNoStore(204, requestId);
    }

    if (route.path === "/users/me" && route.method === "GET") {
      const user = getUser(actor.user.id);
      if (!user) return problem(404, "NOT_FOUND", "Usuario no encontrado", instance, requestId);
      return jsonNoStore(user, 200, requestId);
    }

    if (route.path === "/users/me" && route.method === "PATCH") {
      const body = await parseBody(request);
      const allowedFields = ["firstName", "lastName", "email"] as const;
      const filteredBody: Record<string, unknown> = {};
      for (const key of allowedFields) {
        if (key in body) filteredBody[key] = body[key];
      }
      const user = updateUser(actor.user.id, filteredBody);
      if (!user) return problem(404, "NOT_FOUND", "Usuario no encontrado", instance, requestId);
      return jsonNoStore(user, 200, requestId);
    }

    if (route.path === "/groups" && route.method === "GET") {
      return jsonNoStore(paginate(listGroups(isStaff(actor) && url.searchParams.get("includeInactive") === "true"), url), 200, requestId);
    }

    if (route.path === "/groups" && route.method === "POST") {
      if (!isGlobalAdmin(actor)) return problem(403, "PERMISSION_DENIED", "Solo administración global puede crear grupos", instance, requestId);
      const body = await parseBody(request);
      const existing = readMockIdempotency({ actorId: actor.user.id, operation: "createGroup", key: idempotencyKey ?? null, body });
      if (existing) return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      const group = createGroup(body as components["schemas"]["CreateGroupRequest"]);
      writeMockIdempotency({ actorId: actor.user.id, operation: "createGroup", key: idempotencyKey ?? "", requestBody: body, body: group, status: 201 });
      return jsonNoStore(group, 201, requestId);
    }

    if (route.path === "/groups/{groupId}" && route.method === "GET") {
      const group = getGroup(route.params.groupId ?? "");
      if (!group) return problem(404, "NOT_FOUND", "Grupo no encontrado", instance, requestId);
      return jsonNoStore(group, 200, requestId);
    }

    if (route.path === "/groups/{groupId}" && route.method === "PATCH") {
      if (!isGlobalAdmin(actor)) return problem(403, "PERMISSION_DENIED", "Solo administración global puede editar grupos", instance, requestId);
      const body = await parseBody(request);
      const group = updateGroup(route.params.groupId ?? "", body);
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
      const existing = readMockIdempotency({ actorId: actor.user.id, operation: `createMembership:${groupId}`, key: idempotencyKey ?? null, body });
      if (existing) return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      const membership = createMembership(groupId, body as components["schemas"]["CreateMembershipRequest"]);
      writeMockIdempotency({ actorId: actor.user.id, operation: `createMembership:${groupId}`, key: idempotencyKey ?? "", requestBody: body, body: membership, status: 201 });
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
    return handleMockError(error, instance, requestId, {
      USER_DOCUMENT_EXISTS: { status: 409, title: "El documento ya está registrado" },
      USER_EMAIL_EXISTS: { status: 409, title: "El correo ya está registrado" },
    });
  }
}
