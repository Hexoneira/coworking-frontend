import { readMockIdempotency, writeMockIdempotency } from "./mock-idempotency";
import {
  createReservationRecord,
  listReservationRecords,
  getReservationRecord,
  reviewReservationRecord,
  cancelReservationRecord,
  checkAvailability,
  listReservationRecordsForReport,
  resetReservationMockState,
} from "./reservation-store";
import {
  handleMockError,
  isGlobalAdmin,
  isStaff,
  jsonNoStore,
  paginate,
  parseBody,
  problem,
  requireMockActor,
  type MockRoute,
} from "./mock-utils";
import type { components } from "@/lib/api/schema";

type ReservationRoute = MockRoute;

function handleReservationError(error: unknown, instance: string, requestId: string): Response {
  return handleMockError(error, instance, requestId, {
    SPACE_NOT_FOUND: { status: 404, title: "Espacio no encontrado" },
    SPACE_NOT_RESERVABLE: { status: 422, title: "El espacio no es reservable" },
    SPACE_NOT_OPERATIONAL: { status: 409, title: "El espacio no está operativo" },
    START_MUST_BE_FUTURE: { status: 422, title: "La fecha de inicio debe ser futura" },
    END_AFTER_START: { status: 422, title: "La fecha de fin debe ser posterior a la de inicio" },
    ATTENDEE_COUNT_EXCEEDS_CAPACITY: { status: 422, title: "El número de asistentes excede la capacidad del espacio" },
    RESERVATION_OVERLAP: { status: 409, title: "El intervalo se solapa con otra reserva vigente" },
    RESERVATION_NOT_FOUND: { status: 404, title: "Reserva no encontrada" },
    INVALID_RESERVATION_STATE: { status: 409, title: "La reserva no admite la transición" },
    PERMISSION_DENIED: { status: 403, title: "No tienes permiso para esta operación" },
    RESERVATION_ALREADY_STARTED: { status: 409, title: "La reserva ya comenzó y no se puede cancelar" },
    MEMBERSHIP_REQUIRED: { status: 403, title: "Se requiere membresía activa" },
    ACTIVE_SANCTION: { status: 403, title: "Una amonestación activa bloquea la operación" },
  });
}

export async function handleReservationMock(params: {
  request: Request;
  route: ReservationRoute;
  requestId: string;
}): Promise<Response> {
  const { request, route, requestId } = params;
  const instance = `/api/v1${route.path}`;
  const actor = requireMockActor(request, route, requestId);
  if (actor instanceof Response) return actor;

  const url = new URL(request.url);
  const idempotencyKey = request.headers.get("idempotency-key");

  try {
    if (route.path === "/spaces/availability" && route.method === "GET") {
      const startsAt = url.searchParams.get("startsAt");
      const endsAt = url.searchParams.get("endsAt");
      const type = url.searchParams.get("type") as "MEETING_ROOM" | "COWORKING" | null;
      const minCapacity = url.searchParams.get("minCapacity") ? Number.parseInt(url.searchParams.get("minCapacity")!, 10) : undefined;

      if (!startsAt || !endsAt) {
        return problem(400, "VALIDATION_ERROR", "startsAt y endsAt son obligatorios", instance, requestId);
      }

      const availability = checkAvailability(startsAt, endsAt, type ?? undefined, minCapacity);
      return jsonNoStore(availability, 200, requestId);
    }

    if (route.path === "/reservations" && route.method === "GET") {
      const requesterId = url.searchParams.get("requesterId") ?? (isStaff(actor) ? undefined : actor.user.id);
      const spaceId = url.searchParams.get("spaceId") ?? undefined;
      const status = url.searchParams.get("status") as components["schemas"]["ReservationStatus"] | "BLOCKING" | null;
      const from = url.searchParams.get("from") ?? undefined;
      const to = url.searchParams.get("to") ?? undefined;

      const result = listReservationRecords({ requesterId, spaceId, status: status ?? undefined, from, to });
      return jsonNoStore(paginate(result.items, url), 200, requestId);
    }

    if (route.path === "/users/me/reservations" && route.method === "GET") {
      const status = url.searchParams.get("status") as components["schemas"]["ReservationStatus"] | null;
      const from = url.searchParams.get("from") ?? undefined;
      const to = url.searchParams.get("to") ?? undefined;

      const result = listReservationRecords({ requesterId: actor.user.id, status: status ?? undefined, from, to });
      return jsonNoStore(paginate(result.items, url), 200, requestId);
    }

    if (route.path === "/reservations" && route.method === "POST") {
      const actorMemberships = actor.memberships.filter((m) => m.status === "ACTIVE");
      if (actorMemberships.length === 0) {
        return problem(403, "MEMBERSHIP_REQUIRED", "Se requiere membresía activa", instance, requestId);
      }

      const incidents = await import("./incident-store").then((m) => m.listIncidentRecords());
      const hasActiveSanction = incidents.some(
        (inc) =>
          inc.responsibleUserId === actor.user.id &&
          inc.status === "ACTIVE" &&
          (inc.sanctionEndsAt === null || new Date(inc.sanctionEndsAt) > new Date()),
      );
      if (hasActiveSanction) {
        return problem(403, "ACTIVE_SANCTION", "Una amonestación activa bloquea la operación", instance, requestId);
      }

      const body = await parseBody(request);
      const payload = body as components["schemas"]["CreateReservationRequest"];

      if (!payload.spaceId || !payload.startsAt || !payload.endsAt || !payload.attendeeCount || !payload.reason) {
        return problem(400, "VALIDATION_ERROR", "Faltan campos obligatorios", instance, requestId);
      }

      const existing = readMockIdempotency({ actorId: actor.user.id, operation: "createReservation", key: idempotencyKey, body: payload });
      if (existing) {
        return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      }

      const reservation = createReservationRecord(actor.user.id, payload, idempotencyKey ?? undefined);
      writeMockIdempotency({ actorId: actor.user.id, operation: "createReservation", key: idempotencyKey!, requestBody: payload, body: reservation, status: 201 });
      return jsonNoStore(reservation, 201, requestId);
    }

    if (route.path === "/reservations/{reservationId}" && route.method === "GET") {
      const reservationId = route.params.reservationId ?? "";
      const reservation = getReservationRecord(reservationId);
      if (!reservation) return problem(404, "NOT_FOUND", "Reserva no encontrada", instance, requestId);

      const isOwner = reservation.requesterId === actor.user.id;
      const isStaffMember = isStaff(actor);
      if (!isOwner && !isStaffMember) {
        return problem(403, "PERMISSION_DENIED", "No eres titular ni staff", instance, requestId);
      }

      return jsonNoStore(reservation, 200, requestId);
    }

    if (route.path === "/reservations/{reservationId}/review" && route.method === "POST") {
      if (!isGlobalAdmin(actor)) {
        return problem(403, "PERMISSION_DENIED", "Solo administración global puede revisar reservas", instance, requestId);
      }

      const reservationId = route.params.reservationId ?? "";
      const body = await parseBody(request);
      const payload = body as components["schemas"]["ReviewReservationRequest"];

      if (!payload.decision || !payload.notes) {
        return problem(400, "VALIDATION_ERROR", "Faltan campos obligatorios: decision, notes", instance, requestId);
      }
      if (payload.decision !== "APPROVE" && payload.decision !== "REJECT") {
        return problem(400, "VALIDATION_ERROR", "decision debe ser APPROVE o REJECT", instance, requestId);
      }

      const existing = idempotencyKey
        ? readMockIdempotency({ actorId: actor.user.id, operation: "reviewReservation", key: idempotencyKey, body: payload })
        : null;
      if (existing) {
        return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      }

      const reservation = reviewReservationRecord(reservationId, payload.decision, actor.user.id, payload.notes);
      if (idempotencyKey) {
        writeMockIdempotency({ actorId: actor.user.id, operation: "reviewReservation", key: idempotencyKey, requestBody: payload, body: reservation, status: 200 });
      }
      return jsonNoStore(reservation, 200, requestId);
    }

    if (route.path === "/reservations/{reservationId}/cancel" && route.method === "POST") {
      const reservationId = route.params.reservationId ?? "";
      const reservation = getReservationRecord(reservationId);
      if (!reservation) return problem(404, "NOT_FOUND", "Reserva no encontrada", instance, requestId);

      const isOwner = reservation.requesterId === actor.user.id;
      const isGlobalAdminUser = isGlobalAdmin(actor);
      if (!isOwner && !isGlobalAdminUser) {
        return problem(403, "PERMISSION_DENIED", "No eres titular ni admin global", instance, requestId);
      }

      const existing = idempotencyKey
        ? readMockIdempotency({ actorId: actor.user.id, operation: "cancelReservation", key: idempotencyKey, body: {} })
        : null;
      if (existing) {
        return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      }

      const cancelled = cancelReservationRecord(reservationId, actor.user.id, isGlobalAdminUser);
      if (idempotencyKey) {
        writeMockIdempotency({ actorId: actor.user.id, operation: "cancelReservation", key: idempotencyKey, requestBody: {}, body: cancelled, status: 200 });
      }
      return jsonNoStore(cancelled, 200, requestId);
    }

    return problem(404, "NOT_FOUND", "Endpoint no habilitado", instance, requestId);
  } catch (error) {
    return handleReservationError(error, instance, requestId);
  }
}

export { listReservationRecordsForReport, resetReservationMockState };