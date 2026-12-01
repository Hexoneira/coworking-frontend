import type { components } from "@/lib/api/schema";
import { getSpaceRecord, listSpaceRecords } from "./spatial-store";

export type Reservation = components["schemas"]["Reservation"];
export type ReservationStatus = components["schemas"]["ReservationStatus"];
export type CreateReservationRequest = components["schemas"]["CreateReservationRequest"];
export type ReviewReservationRequest = components["schemas"]["ReviewReservationRequest"];
export type Space = components["schemas"]["Space"];

export type AvailabilityItem = components["schemas"]["AvailabilityItem"];
export type AvailabilityConflict = components["schemas"]["AvailabilityConflict"];
export type AvailabilityResponse = components["schemas"]["AvailabilityResponse"];

interface ReservationRecord extends Reservation {
  idempotencyKey?: string;
}

const reservations = new Map<string, ReservationRecord>();
let sequence = 1;

function nowIso(): string {
  return new Date().toISOString();
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function generateReservationId(): string {
  return `RES-${String(sequence++).padStart(3, "0")}`;
}

function isBlockingStatus(status: ReservationStatus): boolean {
  return status === "PENDING" || status === "APPROVED" || status === "CONFIRMED";
}

function checkOverlap(
  spaceId: string,
  startsAt: string,
  endsAt: string,
  excludeReservationId?: string,
): ReservationRecord | null {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  for (const reservation of reservations.values()) {
    if (reservation.spaceId !== spaceId) continue;
    if (excludeReservationId && reservation.id === excludeReservationId) continue;
    if (!isBlockingStatus(reservation.status)) continue;
    const reservationStart = new Date(reservation.startsAt);
    const reservationEnd = new Date(reservation.endsAt);
    if (start < reservationEnd && end > reservationStart) {
      return reservation;
    }
  }
  return null;
}

export function createReservationRecord(
  requesterId: string,
  payload: CreateReservationRequest,
  idempotencyKey?: string,
): Reservation {
  const space = getSpaceRecord(payload.spaceId);
  if (!space) throw new Error("SPACE_NOT_FOUND");
  if (space.usageMode !== "RESERVABLE") throw new Error("SPACE_NOT_RESERVABLE");
  if (space.operationalStatus !== "OPERATIONAL") throw new Error("SPACE_NOT_OPERATIONAL");

  const start = new Date(payload.startsAt);
  const end = new Date(payload.endsAt);
  const now = new Date();
  if (start <= now) throw new Error("START_MUST_BE_FUTURE");
  if (end <= start) throw new Error("END_AFTER_START");
  if (payload.attendeeCount < 1 || payload.attendeeCount > space.capacity) {
    throw new Error("ATTENDEE_COUNT_EXCEEDS_CAPACITY");
  }

  const overlap = checkOverlap(payload.spaceId, payload.startsAt, payload.endsAt);
  if (overlap) throw new Error("RESERVATION_OVERLAP");

  const reservation: ReservationRecord = {
    id: generateReservationId(),
    spaceId: payload.spaceId,
    requesterId,
    startsAt: payload.startsAt,
    endsAt: payload.endsAt,
    attendeeCount: payload.attendeeCount,
    reason: payload.reason,
    status: "PENDING",
    reviewedBy: null,
    createdAt: nowIso(),
    idempotencyKey,
  };
  reservations.set(reservation.id, reservation);
  return clone(reservation);
}

export function listReservationRecords(params?: {
  requesterId?: string;
  spaceId?: string;
  status?: ReservationStatus | "BLOCKING";
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}): { items: Reservation[]; page: number; pageSize: number; totalItems: number; totalPages: number } {
  let items = [...reservations.values()].map((r) => clone(r));

  if (params?.requesterId) {
    items = items.filter((r) => r.requesterId === params.requesterId);
  }
  if (params?.spaceId) {
    items = items.filter((r) => r.spaceId === params.spaceId);
  }
  if (params?.status) {
    if (params.status === "BLOCKING") {
      items = items.filter((r) => isBlockingStatus(r.status));
    } else {
      items = items.filter((r) => r.status === params.status);
    }
  }
  if (params?.from) {
    const fromDate = new Date(params.from);
    items = items.filter((r) => new Date(r.endsAt) >= fromDate);
  }
  if (params?.to) {
    const toDate = new Date(params.to);
    items = items.filter((r) => new Date(r.startsAt) <= toDate);
  }

  items.sort((a, b) => {
    const aTime = new Date(a.createdAt).getTime();
    const bTime = new Date(b.createdAt).getTime();
    if (aTime !== bTime) return bTime - aTime;
    return a.id.localeCompare(b.id);
  });

  const page = Math.max(1, params?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 20));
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

export function getReservationRecord(reservationId: string): Reservation | null {
  const reservation = reservations.get(reservationId);
  return reservation ? clone(reservation) : null;
}

export function reviewReservationRecord(
  reservationId: string,
  decision: "APPROVE" | "REJECT",
  reviewerId: string,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _notes: string,
): Reservation {
  const reservation = reservations.get(reservationId);
  if (!reservation) throw new Error("RESERVATION_NOT_FOUND");
  if (reservation.status !== "PENDING") throw new Error("INVALID_RESERVATION_STATE");

  const newStatus: ReservationStatus = decision === "APPROVE" ? "CONFIRMED" : "REJECTED";
  const updated: ReservationRecord = {
    ...reservation,
    status: newStatus,
    reviewedBy: reviewerId,
  };
  reservations.set(reservationId, updated);
  return clone(updated);
}

export function cancelReservationRecord(reservationId: string, actorId: string, isGlobalAdmin: boolean): Reservation {
  const reservation = reservations.get(reservationId);
  if (!reservation) throw new Error("RESERVATION_NOT_FOUND");
  if (reservation.status === "CANCELLED" || reservation.status === "REJECTED") {
    throw new Error("INVALID_RESERVATION_STATE");
  }
  if (!isGlobalAdmin && reservation.requesterId !== actorId) {
    throw new Error("PERMISSION_DENIED");
  }
  const now = new Date();
  const start = new Date(reservation.startsAt);
  if (!isGlobalAdmin && start <= now) {
    throw new Error("RESERVATION_ALREADY_STARTED");
  }

  const updated: ReservationRecord = {
    ...reservation,
    status: "CANCELLED",
  };
  reservations.set(reservationId, updated);
  return clone(updated);
}

export function checkAvailability(
  startsAt: string,
  endsAt: string,
  type?: "MEETING_ROOM" | "COWORKING",
  minCapacity?: number,
): AvailabilityResponse {
  const spaces = listSpaceRecords();
  const start = new Date(startsAt);
  const end = new Date(endsAt);

  const items: AvailabilityItem[] = spaces
    .filter((space) => {
      if (type && space.type !== type) return false;
      if (minCapacity && space.capacity < minCapacity) return false;
      return true;
    })
    .map((space) => {
      if (space.operationalStatus !== "OPERATIONAL") {
        return {
          spaceId: space.id,
          name: space.name,
          available: false,
          reason: space.operationalStatus === "MAINTENANCE" ? "SPACE_MAINTENANCE" : "SPACE_INACTIVE",
          conflicts: undefined,
        };
      }
      if (space.usageMode !== "RESERVABLE") {
        return {
          spaceId: space.id,
          name: space.name,
          available: true,
          reason: null,
          conflicts: undefined,
        };
      }

      const conflicts: AvailabilityConflict[] = [];
      for (const reservation of reservations.values()) {
        if (reservation.spaceId !== space.id) continue;
        if (!isBlockingStatus(reservation.status)) continue;
        const resStart = new Date(reservation.startsAt);
        const resEnd = new Date(reservation.endsAt);
        if (start < resEnd && end > resStart) {
          conflicts.push({
            reservationId: reservation.id,
            startsAt: reservation.startsAt,
            endsAt: reservation.endsAt,
          });
        }
      }

      return {
        spaceId: space.id,
        name: space.name,
        available: conflicts.length === 0,
        reason: conflicts.length > 0 ? "RESERVATION_OVERLAP" : null,
        conflicts: conflicts.length > 0 ? conflicts : undefined,
      };
    });

  return { startsAt, endsAt, items };
}

export function listReservationRecordsForReport(): Reservation[] {
  return [...reservations.values()].map((r) => clone(r));
}

export function resetReservationMockState(): void {
  reservations.clear();
  sequence = 1;
}