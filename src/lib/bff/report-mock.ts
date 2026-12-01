import type { MockRoute } from "./mock-utils";
import { isGlobalAdmin, isGroupMember, isStaff, jsonNoStore, problem, requireMockActor } from "./mock-utils";
import { listAccessEventRecords } from "./access-store";
import { listReservationRecordsForReport } from "./reservation-store";
import { listLoanRecords, listObjectRecords } from "./inventory-store";
import { getGroup } from "./group-store";
import type { components } from "@/lib/api/schema";

function readInterval(url: URL): { from: string; to: string; fromTime: number; toTime: number } | null {
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  const fromTime = Date.parse(from);
  const toTime = Date.parse(to);
  if (!from || !to || !Number.isFinite(fromTime) || !Number.isFinite(toTime) || fromTime >= toTime) return null;
  return { from, to, fromTime, toTime };
}

function invalidInterval(instance: string, requestId: string): Response {
  return problem(400, "VALIDATION_ERROR", "El intervalo debe tener fechas RFC3339 y un final posterior al inicio", instance, requestId);
}

export function handleReportMock(params: {
  request: Request;
  route: MockRoute;
  requestId: string;
}): Response {
  const { request, route, requestId } = params;
  const instance = `/api/v1${route.path}`;
  const actor = requireMockActor(request, route, requestId);
  if (actor instanceof Response) return actor;
  const url = new URL(request.url);

  if (route.path === "/groups/{groupId}/reports/external-loans") {
    const groupId = route.params.groupId ?? "";
    if (!getGroup(groupId)) return problem(404, "NOT_FOUND", "Grupo no encontrado", instance, requestId);
    if (!isStaff(actor) && !isGroupMember(actor, groupId)) {
      return problem(403, "PERMISSION_DENIED", "No eres miembro del grupo ni staff", instance, requestId);
    }
    const totalInventory = listObjectRecords({ ownerGroupId: groupId }).length;
    const externalObjectIds = new Set(
      listLoanRecords({ ownerGroupId: groupId, openOnly: true })
        .filter((loan) => loan.borrowerGroupId !== groupId)
        .map((loan) => loan.objectId),
    );
    const externalLoanedObjects = externalObjectIds.size;
    const percentage = totalInventory === 0 ? "0.00" : ((externalLoanedObjects / totalInventory) * 100).toFixed(2);
    const body: components["schemas"]["ExternalLoansReportResponse"] = {
      groupId,
      totalInventory,
      externalLoanedObjects,
      percentage,
      calculatedAt: new Date().toISOString(),
    };
    return jsonNoStore(body, 200, requestId);
  }

  const interval = readInterval(url);
  if (!interval) return invalidInterval(instance, requestId);
  const { from, to, fromTime, toTime } = interval;

  if (route.path === "/reports/guest-entries") {
    const hostId = url.searchParams.get("hostId") ?? "";
    if (!hostId) return problem(400, "VALIDATION_ERROR", "hostId es obligatorio", instance, requestId);
    if (!isStaff(actor) && actor.user.id !== hostId) {
      return problem(403, "PERMISSION_DENIED", "Solo puedes consultar tus propios invitados", instance, requestId);
    }
    const entries = listAccessEventRecords().filter(
      (event) =>
        event.subjectType === "GUEST" &&
        event.direction === "ENTRY" &&
        event.host?.id === hostId &&
        Date.parse(event.occurredAt) >= fromTime &&
        Date.parse(event.occurredAt) <= toTime,
    );
    const body: components["schemas"]["GuestEntriesReportResponse"] = {
      hostId,
      from,
      to,
      uniqueGuests: new Set(entries.map((event) => event.subjectId)).size,
      totalEntries: entries.length,
    };
    return jsonNoStore(body, 200, requestId);
  }

  if (route.path === "/reports/presence") {
    const allowed = isGlobalAdmin(actor) || actor.user.globalRole === "SUPERVISOR" || actor.user.globalRole === "RECEPTIONIST";
    if (!allowed) return problem(403, "PERMISSION_DENIED", "No tienes permiso para consultar presencia", instance, requestId);
    const items = listAccessEventRecords()
      .filter((event) => {
        const entryAt = Date.parse(event.entryAt ?? event.occurredAt);
        const exitAt = event.exitAt ? Date.parse(event.exitAt) : Number.POSITIVE_INFINITY;
        return entryAt <= toTime && exitAt >= fromTime;
      })
      .map((event) => ({
        subjectType: event.subjectType,
        subjectId: event.subjectId,
        displayName: event.displayName,
        entryAt: event.entryAt ?? event.occurredAt,
        exitAt: event.exitAt,
        hostId: event.host?.id ?? event.subjectId,
      }));
    return jsonNoStore({ from, to, items }, 200, requestId);
  }

  if (route.path === "/reports/reservation-conflicts") {
    if (!isGlobalAdmin(actor) && actor.user.globalRole !== "SUPERVISOR") {
      return problem(403, "PERMISSION_DENIED", "Solo supervisión o administración global puede consultar conflictos", instance, requestId);
    }
    const spaceId = url.searchParams.get("spaceId") ?? "";
    const reservations = listReservationRecordsForReport()
      .filter((reservation) =>
        reservation.spaceId === spaceId &&
        ["PENDING", "APPROVED", "CONFIRMED"].includes(reservation.status) &&
        Date.parse(reservation.startsAt) < toTime &&
        Date.parse(reservation.endsAt) > fromTime,
      )
      .sort((a, b) => a.id.localeCompare(b.id));
    const items: components["schemas"]["ReservationConflict"][] = [];
    for (const [index, first] of reservations.entries()) {
      for (const second of reservations.slice(index + 1)) {
        const overlapStartsAt = Math.max(Date.parse(first.startsAt), Date.parse(second.startsAt));
        const overlapEndsAt = Math.min(Date.parse(first.endsAt), Date.parse(second.endsAt));
        if (overlapStartsAt < overlapEndsAt) {
          items.push({
            firstReservationId: first.id,
            secondReservationId: second.id,
            overlapStartsAt: new Date(overlapStartsAt).toISOString(),
            overlapEndsAt: new Date(overlapEndsAt).toISOString(),
          });
        }
      }
    }
    return jsonNoStore({ spaceId, items }, 200, requestId);
  }

  return problem(404, "NOT_FOUND", "Reporte no habilitado", instance, requestId);
}
