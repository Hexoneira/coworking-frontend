import { readMockIdempotency, writeMockIdempotency } from "./mock-idempotency";
import {
  cancelInvitation,
  createInvitation,
  generateGuestQRCredential,
  generateMemberQRCredential,
  getCurrentOccupancy,
  getGuestPassByToken,
  getGuestPassData,
  getInvitationByHostId,
  getInvitationDetail,
  getMyAccessEvents,
  listAccessEventRecords,
  listAccessEvents,
  listInvitationRecords,
  manualAccess,
  renewInvitation,
  rotateInvitationPass,
  scanAccess,
} from "./access-store";
import {
  handleMockError,
  isGlobalAdmin,
  isStaff,
  jsonNoStore,
  paginate,
  parseBody,
  problem,
  requireMockActor,
  type MockActor,
  type MockRoute,
} from "./mock-utils";
import type { components } from "@/lib/api/schema";

type AccessRoute = MockRoute;

function isReceptionist(actor: MockActor): boolean {
  return actor.user.globalRole === "RECEPTIONIST";
}

function isReceptionOrGlobalAdmin(actor: MockActor): boolean {
  return isReceptionist(actor) || isGlobalAdmin(actor);
}

function canAccessReceptionFeatures(actor: MockActor): boolean {
  return isReceptionist(actor) || isStaff(actor) || isGlobalAdmin(actor);
}

function handleAccessError(error: unknown, instance: string, requestId: string): Response {
  return handleMockError(error, instance, requestId, {
    HOST_OR_SPACE_NOT_FOUND: { status: 404, title: "Anfitrión o espacio no encontrado" },
    PERMISSION_DENIED: { status: 403, title: "No tienes permiso para esta operación" },
    INVALID_INVITATION_STATE: { status: 409, title: "La invitación no permite esta acción" },
    ALREADY_RENEWED: { status: 409, title: "La invitación ya fue renovada" },
    ALREADY_EXPIRED: { status: 409, title: "La invitación ya expiró" },
    QR_INVALID: { status: 401, title: "Credencial QR inválida" },
    QR_EXPIRED: { status: 410, title: "Credencial QR expirada" },
    QR_REUSED: { status: 409, title: "Credencial QR ya consumida" },
    ALREADY_INSIDE: { status: 409, title: "Ya existe un acceso abierto" },
    NOT_INSIDE: { status: 409, title: "No existe acceso abierto para registrar salida" },
    INVITATION_NOT_VALID: { status: 409, title: "La invitación no permite el ingreso" },
    INVITATION_NOT_FOUND: { status: 404, title: "Invitación no encontrada" },
    ACCOUNT_INACTIVE: { status: 403, title: "La cuenta está inactiva" },
    ACTIVE_GUEST_LIMIT: { status: 409, title: "El anfitrión ya tiene una visita abierta" },
  });
}

function requireGuestPass(request: Request, route: AccessRoute, requestId: string): { invitationId: string; token: string } | Response {
  const instance = `/api/v1${route.path}`;
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return problem(401, "QR_INVALID", "Pase de invitado inválido o expirado", instance, requestId);
  }
  const token = authHeader.slice(7);
  const record = getGuestPassByToken(token);
  if (!record) {
    return problem(401, "QR_INVALID", "Pase de invitado inválido o expirado", instance, requestId);
  }
  const inv = getInvitationDetail(record.invitationId);
  if (!inv || inv.status === "CANCELLED" || inv.status === "EXPIRED" || new Date(inv.validUntil) <= new Date()) {
    return problem(401, "QR_INVALID", "Pase de invitado inválido o expirado", instance, requestId);
  }
  return { invitationId: record.invitationId, token };
}

export async function handleAccessMock(params: {
  request: Request;
  route: AccessRoute;
  requestId: string;
}): Promise<Response> {
  const { request, route, requestId } = params;
  const instance = `/api/v1${route.path}`;
  const url = new URL(request.url);

  try {
    if (route.path === "/invitations" && route.method === "GET") {
      const actor = requireMockActor(request, route, requestId);
      if (actor instanceof Response) return actor;

      const hostId = url.searchParams.get("hostId");
      const status = url.searchParams.get("status") as components["schemas"]["InvitationStatus"] | null;
      const from = url.searchParams.get("from") ?? undefined;
      const to = url.searchParams.get("to") ?? undefined;

      let invitations: components["schemas"]["Invitation"][];

      if (hostId === "me") {
        invitations = getInvitationByHostId(actor.user.id);
      } else if (hostId) {
        if (!isStaff(actor) && actor.user.id !== hostId) {
          return problem(403, "PERMISSION_DENIED", "No tienes permiso para consultar estas invitaciones", instance, requestId);
        }
        invitations = getInvitationByHostId(hostId);
      } else if (isStaff(actor)) {
        invitations = listInvitationRecords();
      } else {
        invitations = getInvitationByHostId(actor.user.id);
      }

      if (status) {
        invitations = invitations.filter((inv) => inv.status === status);
      }
      if (from) {
        const fromDate = new Date(from);
        invitations = invitations.filter((inv) => new Date(inv.createdAt) >= fromDate);
      }
      if (to) {
        const toDate = new Date(to);
        invitations = invitations.filter((inv) => new Date(inv.createdAt) <= toDate);
      }

      invitations.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      return jsonNoStore(paginate(invitations, url), 200, requestId);
    }

    if (route.path === "/invitations" && route.method === "POST") {
      const actor = requireMockActor(request, route, requestId);
      if (actor instanceof Response) return actor;

      const body = await parseBody(request);
      const idempotencyKey = request.headers.get("idempotency-key");
      const existing = readMockIdempotency({
        actorId: actor.user.id,
        operation: "createInvitation",
        key: idempotencyKey,
        body,
      });
      if (existing) {
        return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      }

      const guest = body.guest as components["schemas"]["Guest"];
      const spaceId = body.spaceId as string;
      const purpose = body.purpose as string;
      const validForMinutes = Number(body.validForMinutes);

      if (!guest?.documentNumber || !guest?.firstName || !guest?.lastName || !guest?.email || !guest?.phone) {
        return problem(422, "VALIDATION_ERROR", "Datos del invitado incompletos", instance, requestId);
      }
      if (!spaceId || !purpose || !Number.isInteger(validForMinutes) || validForMinutes < 15 || validForMinutes > 120) {
        return problem(422, "VALIDATION_ERROR", "Parámetros inválidos", instance, requestId);
      }

      const activeInvitation = getInvitationByHostId(actor.user.id).find(
        (inv) => inv.status === "SCHEDULED" || inv.status === "IN_PROGRESS",
      );
      if (activeInvitation) {
        return problem(409, "ACTIVE_GUEST_LIMIT", "El anfitrión ya tiene una invitación abierta", instance, requestId);
      }

      const result = createInvitation({
        hostId: actor.user.id,
        guest,
        spaceId,
        purpose,
        validForMinutes,
      });

      const responseBody: components["schemas"]["GuestPass"] = {
        invitation: {
          id: result.invitation.id,
          status: result.invitation.status,
          validUntil: result.invitation.validUntil,
        },
        guestPassToken: result.guestPassToken,
        guestPassPath: result.guestPassPath,
      };
      writeMockIdempotency({
        actorId: actor.user.id,
        operation: "createInvitation",
        key: idempotencyKey!,
        requestBody: body,
        body: responseBody,
        status: 201,
      });

      return jsonNoStore(responseBody, 201, requestId);
    }

    if (route.path === "/invitations/{invitationId}" && route.method === "GET") {
      const actor = requireMockActor(request, route, requestId);
      if (actor instanceof Response) return actor;

      const invitationId = route.params.invitationId ?? "";
      const invitation = getInvitationDetail(invitationId);
      if (!invitation) return problem(404, "NOT_FOUND", "Invitación no encontrada", instance, requestId);

      const invRecord = getInvitationDetail(invitationId);
      if (!invRecord) return problem(404, "NOT_FOUND", "Invitación no encontrada", instance, requestId);

      const isHost = actor.user.id === invRecord.hostId;
      const isReception = isReceptionist(actor);
      const isStaffMember = isStaff(actor);

      if (!isHost && !isReception && !isStaffMember) {
        return problem(403, "PERMISSION_DENIED", "No eres anfitrión, recepción ni staff", instance, requestId);
      }

      return jsonNoStore(invitation, 200, requestId);
    }

    if (route.path === "/invitations/{invitationId}/cancel" && route.method === "POST") {
      const actor = requireMockActor(request, route, requestId);
      if (actor instanceof Response) return actor;

      const invitationId = route.params.invitationId ?? "";
      const invitation = getInvitationDetail(invitationId);
      if (!invitation) return problem(404, "NOT_FOUND", "Invitación no encontrada", instance, requestId);

      const isHost = actor.user.id === invitation.hostId;
      if (!isHost && !isGlobalAdmin(actor)) {
        return problem(403, "PERMISSION_DENIED", "No eres anfitrión ni admin global", instance, requestId);
      }

      try {
        const updated = cancelInvitation(invitationId, actor.user.id, isGlobalAdmin(actor));
        if (!updated) return problem(404, "NOT_FOUND", "Invitación no encontrada", instance, requestId);
        return jsonNoStore(updated, 200, requestId);
      } catch (error) {
        return handleAccessError(error, instance, requestId);
      }
    }

    if (route.path === "/invitations/{invitationId}/renew" && route.method === "POST") {
      const actor = requireMockActor(request, route, requestId);
      if (actor instanceof Response) return actor;

      const invitationId = route.params.invitationId ?? "";
      const invitation = getInvitationDetail(invitationId);
      if (!invitation) return problem(404, "NOT_FOUND", "Invitación no encontrada", instance, requestId);

      if (actor.user.id !== invitation.hostId) {
        return problem(403, "PERMISSION_DENIED", "No eres el anfitrión", instance, requestId);
      }

      const body = await parseBody(request);
      const validForMinutes = Number(body.validForMinutes);
      if (!Number.isInteger(validForMinutes) || validForMinutes < 15 || validForMinutes > 120) {
        return problem(422, "VALIDATION_ERROR", "validForMinutes fuera de rango", instance, requestId);
      }

      try {
        const updated = renewInvitation(invitationId, actor.user.id, validForMinutes);
        if (!updated) return problem(404, "NOT_FOUND", "Invitación no encontrada", instance, requestId);
        return jsonNoStore(updated, 200, requestId);
      } catch (error) {
        return handleAccessError(error, instance, requestId);
      }
    }

    if (route.path === "/invitations/{invitationId}/rotate-pass" && route.method === "POST") {
      const actor = requireMockActor(request, route, requestId);
      if (actor instanceof Response) return actor;

      const invitationId = route.params.invitationId ?? "";
      const invitation = getInvitationDetail(invitationId);
      if (!invitation) return problem(404, "NOT_FOUND", "Invitación no encontrada", instance, requestId);

      const isHost = actor.user.id === invitation.hostId;
      if (!isHost && !isGlobalAdmin(actor)) {
        return problem(403, "PERMISSION_DENIED", "No eres anfitrión ni admin global", instance, requestId);
      }

      try {
        const result = rotateInvitationPass(invitationId, actor.user.id, isGlobalAdmin(actor));
        if (!result) return problem(404, "NOT_FOUND", "Invitación no encontrada", instance, requestId);
        return jsonNoStore(result, 200, requestId);
      } catch (error) {
        return handleAccessError(error, instance, requestId);
      }
    }

    if (route.path === "/users/me/invitations" && route.method === "GET") {
      const actor = requireMockActor(request, route, requestId);
      if (actor instanceof Response) return actor;

      let invitations = getInvitationByHostId(actor.user.id);

      const status = url.searchParams.get("status") as components["schemas"]["InvitationStatus"] | null;
      const from = url.searchParams.get("from") ?? undefined;
      const to = url.searchParams.get("to") ?? undefined;

      if (status) {
        invitations = invitations.filter((inv) => inv.status === status);
      }
      if (from) {
        const fromDate = new Date(from);
        invitations = invitations.filter((inv) => new Date(inv.createdAt) >= fromDate);
      }
      if (to) {
        const toDate = new Date(to);
        invitations = invitations.filter((inv) => new Date(inv.createdAt) <= toDate);
      }

      invitations.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      return jsonNoStore(paginate(invitations, url), 200, requestId);
    }

    if (route.path === "/users/me/access-credential" && route.method === "POST") {
      const actor = requireMockActor(request, route, requestId);
      if (actor instanceof Response) return actor;

      if (!actor.user.active) {
        return problem(403, "ACCOUNT_INACTIVE", "La cuenta está inactiva", instance, requestId);
      }

      const memberships = actor.memberships;
      const hasActiveMembership = memberships.some((m) => m.status === "ACTIVE");
      if (!hasActiveMembership) {
        return problem(403, "MEMBERSHIP_REQUIRED", "Se requiere membresía activa", instance, requestId);
      }

      const existing = [...listAccessEventRecords()].find(
        (ae) => ae.subjectType === "MEMBER" && ae.subjectId === actor.user.id && ae.exitAt === null,
      );
      if (existing) {
        return problem(409, "ALREADY_INSIDE", "Ya existe un acceso abierto", instance, requestId);
      }

      const credential = generateMemberQRCredential(actor.user.id);
      if (!credential) return problem(500, "INTERNAL_ERROR", "No fue posible generar la credencial", instance, requestId);

      return jsonNoStore(credential, 200, requestId);
    }

    if (route.path === "/users/me/access-events" && route.method === "GET") {
      const actor = requireMockActor(request, route, requestId);
      if (actor instanceof Response) return actor;

      const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
      const pageSize = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get("pageSize") ?? "20", 10) || 20));
      const from = url.searchParams.get("from") ?? undefined;
      const to = url.searchParams.get("to") ?? undefined;

      const result = getMyAccessEvents(actor.user.id, { from, to, page, pageSize });
      return jsonNoStore(result, 200, requestId);
    }

    if (route.path === "/guest-pass" && route.method === "GET") {
      const guestPass = requireGuestPass(request, route, requestId);
      if (guestPass instanceof Response) return guestPass;

      const data = getGuestPassData(guestPass.token);
      if (!data) return problem(401, "QR_INVALID", "Pase de invitado inválido o expirado", instance, requestId);

      return jsonNoStore(data, 200, requestId);
    }

    if (route.path === "/guest-pass/access-credential" && route.method === "POST") {
      const guestPass = requireGuestPass(request, route, requestId);
      if (guestPass instanceof Response) return guestPass;

      const credential = generateGuestQRCredential(guestPass.invitationId);
      if (!credential) {
        return problem(409, "INVITATION_NOT_VALID", "La invitación no permite el ingreso", instance, requestId);
      }

      return jsonNoStore(credential, 200, requestId);
    }

    if (route.path === "/access-events/scan" && route.method === "POST") {
      const actor = requireMockActor(request, route, requestId);
      if (actor instanceof Response) return actor;

      if (!isReceptionOrGlobalAdmin(actor)) {
        return problem(403, "PERMISSION_DENIED", "No eres recepción ni admin global", instance, requestId);
      }

      const body = await parseBody(request);
      const idempotencyKey = request.headers.get("idempotency-key");
      const existing = readMockIdempotency({
        actorId: actor.user.id,
        operation: "scanAccess",
        key: idempotencyKey,
        body,
      });
      if (existing) {
        return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      }

      const qrToken = body.qrToken as string;
      const direction = body.direction as components["schemas"]["AccessDirection"];
      const checkpointId = body.checkpointId as string;

      if (!qrToken || !direction || !checkpointId) {
        return problem(422, "VALIDATION_ERROR", "Faltan campos requeridos", instance, requestId);
      }
      if (direction !== "ENTRY" && direction !== "EXIT") {
        return problem(422, "VALIDATION_ERROR", "Dirección inválida", instance, requestId);
      }

      try {
        const event = scanAccess({ qrToken, direction, checkpointId });
        writeMockIdempotency({
          actorId: actor.user.id,
          operation: "scanAccess",
          key: idempotencyKey!,
          requestBody: body,
          body: event,
          status: 201,
        });
        return jsonNoStore(event, 201, requestId);
      } catch (error) {
        return handleAccessError(error, instance, requestId);
      }
    }

    if (route.path === "/access-events/manual" && route.method === "POST") {
      const actor = requireMockActor(request, route, requestId);
      if (actor instanceof Response) return actor;

      if (!isReceptionOrGlobalAdmin(actor)) {
        return problem(403, "PERMISSION_DENIED", "No eres recepción ni admin global", instance, requestId);
      }

      const body = await parseBody(request);
      const idempotencyKey = request.headers.get("idempotency-key");
      const existing = readMockIdempotency({
        actorId: actor.user.id,
        operation: "manualAccess",
        key: idempotencyKey,
        body,
      });
      if (existing) {
        return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      }

      const subjectType = body.subjectType as components["schemas"]["SubjectType"];
      const memberId = body.memberId as string | undefined;
      const invitationId = body.invitationId as string | undefined;
      const direction = body.direction as components["schemas"]["AccessDirection"];
      const checkpointId = body.checkpointId as string;
      const reason = body.reason as string;

      if (!subjectType || !direction || !checkpointId || !reason) {
        return problem(422, "VALIDATION_ERROR", "Faltan campos requeridos", instance, requestId);
      }
      if (subjectType === "MEMBER" && !memberId) {
        return problem(422, "VALIDATION_ERROR", "Se requiere memberId para miembros", instance, requestId);
      }
      if (subjectType === "GUEST" && !invitationId) {
        return problem(422, "VALIDATION_ERROR", "Se requiere invitationId para invitados", instance, requestId);
      }
      if (direction !== "ENTRY" && direction !== "EXIT") {
        return problem(422, "VALIDATION_ERROR", "Dirección inválida", instance, requestId);
      }

      try {
        const event = manualAccess({
          subjectType,
          memberId,
          invitationId,
          direction,
          checkpointId,
          reason,
        });
        writeMockIdempotency({
          actorId: actor.user.id,
          operation: "manualAccess",
          key: idempotencyKey!,
          requestBody: body,
          body: event,
          status: 201,
        });
        return jsonNoStore(event, 201, requestId);
      } catch (error) {
        return handleAccessError(error, instance, requestId);
      }
    }

    if (route.path === "/access-events/current" && route.method === "GET") {
      const actor = requireMockActor(request, route, requestId);
      if (actor instanceof Response) return actor;

      if (!canAccessReceptionFeatures(actor)) {
        return problem(403, "PERMISSION_DENIED", "No tienes permiso para consultar la ocupación", instance, requestId);
      }

      const occupancy = getCurrentOccupancy();
      return jsonNoStore(occupancy, 200, requestId);
    }

    if (route.path === "/access-events" && route.method === "GET") {
      const actor = requireMockActor(request, route, requestId);
      if (actor instanceof Response) return actor;

      if (!canAccessReceptionFeatures(actor)) {
        return problem(403, "PERMISSION_DENIED", "No tienes permiso para consultar el historial de accesos", instance, requestId);
      }

      const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
      const pageSize = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get("pageSize") ?? "20", 10) || 20));
      const subjectType = url.searchParams.get("subjectType") as components["schemas"]["SubjectType"] | null;
      const subjectId = url.searchParams.get("subjectId") ?? undefined;
      const from = url.searchParams.get("from") ?? undefined;
      const to = url.searchParams.get("to") ?? undefined;

      const result = listAccessEvents({
        subjectType: subjectType ?? undefined,
        subjectId,
        from,
        to,
        page,
        pageSize,
      });

      return jsonNoStore(result, 200, requestId);
    }

    return problem(404, "NOT_FOUND", "Endpoint no habilitado", instance, requestId);
  } catch (error) {
    return handleAccessError(error, instance, requestId);
  }
}