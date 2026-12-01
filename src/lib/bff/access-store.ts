import type { components } from "@/lib/api/schema";
import { getUser } from "./group-store";
import { listSpaceRecords } from "./spatial-store";

export type Invitation = components["schemas"]["Invitation"];
export type Guest = components["schemas"]["Guest"];
export type AccessEvent = components["schemas"]["AccessEvent"];
export type QRCredential = components["schemas"]["QRCredential"];
export type GuestPassData = components["schemas"]["GuestPassData"];
export type InvitationStatus = components["schemas"]["InvitationStatus"];
export type SubjectType = components["schemas"]["SubjectType"];
export type AccessDirection = components["schemas"]["AccessDirection"];

interface InvitationRecord extends Invitation {
  guestPassTokenHash: string;
  guestPassToken: string;
  renewed: boolean;
}

type AccessEventRecord = AccessEvent;

interface QRCredentialRecord {
  token: string;
  tokenHash: string;
  subjectType: SubjectType;
  subjectId: string;
  expiresAt: string;
  consumed: boolean;
  consumedAt?: string;
}

interface GuestPassRecord {
  invitationId: string;
  tokenHash: string;
  token: string;
}

const invitations = new Map<string, InvitationRecord>();
const accessEvents = new Map<string, AccessEventRecord>();
const qrCredentials = new Map<string, QRCredentialRecord>();
const guestPasses = new Map<string, GuestPassRecord>();

let accessIdCounter = 1;
let invitationIdCounter = 1;

function nowIso(): string {
  return new Date().toISOString();
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

function generateOpaqueToken(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hashToken(token: string): string {
  return `hash_${token}`;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function toInvitation(record: InvitationRecord): Invitation {
  const value: Partial<InvitationRecord> = clone(record);
  delete value.guestPassTokenHash;
  delete value.guestPassToken;
  delete value.renewed;
  return value as Invitation;
}

function createInitialInvitations(): void {
  const host = getUser("U001");
  const space = listSpaceRecords().find((s) => s.id === "ESP01");
  if (!host || !space) return;

  const now = new Date();
  const invitationId = `V${String(invitationIdCounter++).padStart(3, "0")}`;
  const guestPassToken = generateOpaqueToken();

  const invitation: InvitationRecord = {
    id: invitationId,
    hostId: "U001",
    guest: {
      documentNumber: "1010101010",
      firstName: "Pedro",
      lastName: "Gonzalez",
      email: "pedro@example.com",
      phone: "3001234567",
    },
    spaceId: "ESP01",
    purpose: "Visita técnica",
    status: "EXPIRED",
    createdAt: new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(),
    validUntil: new Date(now.getTime() - 60 * 60 * 1000).toISOString(),
    entryAt: null,
    exitAt: null,
    guestPassTokenHash: hashToken(guestPassToken),
    guestPassToken,
    renewed: false,
  };

  invitations.set(invitationId, invitation);
  guestPasses.set(hashToken(guestPassToken), {
    invitationId,
    tokenHash: hashToken(guestPassToken),
    token: guestPassToken,
  });
}

function seedState(): void {
  invitations.clear();
  accessEvents.clear();
  qrCredentials.clear();
  guestPasses.clear();
  accessIdCounter = 1;
  invitationIdCounter = 1;
  createInitialInvitations();
}

seedState();

export function resetAccessMockState(): void {
  seedState();
}

export function listInvitationRecords(): Invitation[] {
  return [...invitations.values()].map(toInvitation);
}

export function listAccessEventRecords(): AccessEvent[] {
  return [...accessEvents.values()].map(clone);
}

export function getInvitationById(invitationId: string): InvitationRecord | null {
  return invitations.get(invitationId) ?? null;
}

export function getInvitationByHostId(hostId: string): InvitationRecord[] {
  return [...invitations.values()].filter((inv) => inv.hostId === hostId);
}

export function getActiveInvitationByHostId(hostId: string): InvitationRecord | null {
  const now = new Date();
  return (
    [...invitations.values()].find(
      (inv) =>
        inv.hostId === hostId &&
        (inv.status === "SCHEDULED" || inv.status === "IN_PROGRESS") &&
        new Date(inv.validUntil) > now,
    ) ?? null
  );
}

export function createInvitation(params: {
  hostId: string;
  guest: Guest;
  spaceId: string;
  purpose: string;
  validForMinutes: number;
}): { invitation: Invitation; guestPassToken: string; guestPassPath: string } {
  const host = getUser(params.hostId);
  const space = listSpaceRecords().find((s) => s.id === params.spaceId);
  if (!host || !space) throw new Error("HOST_OR_SPACE_NOT_FOUND");

  const now = new Date();
  const validUntil = addMinutes(now, params.validForMinutes);
  const invitationId = `V${String(invitationIdCounter++).padStart(3, "0")}`;
  const guestPassToken = generateOpaqueToken();

  const invitation: InvitationRecord = {
    id: invitationId,
    hostId: params.hostId,
    guest: params.guest,
    spaceId: params.spaceId,
    purpose: params.purpose,
    status: "SCHEDULED",
    createdAt: now.toISOString(),
    validUntil: validUntil.toISOString(),
    entryAt: null,
    exitAt: null,
    guestPassTokenHash: hashToken(guestPassToken),
    guestPassToken,
    renewed: false,
  };

  invitations.set(invitationId, invitation);
  guestPasses.set(hashToken(guestPassToken), {
    invitationId,
    tokenHash: hashToken(guestPassToken),
    token: guestPassToken,
  });

  return {
    invitation: toInvitation(invitation),
    guestPassToken,
    guestPassPath: "/pase/invitado",
  };
}

export function getInvitationDetail(invitationId: string): Invitation | null {
  const inv = invitations.get(invitationId);
  if (!inv) return null;
  return toInvitation(inv);
}

export function cancelInvitation(invitationId: string, actorId: string, isGlobalAdmin: boolean): Invitation | null {
  const inv = invitations.get(invitationId);
  if (!inv) return null;
  if (!isGlobalAdmin && inv.hostId !== actorId) throw new Error("PERMISSION_DENIED");
  if (inv.status === "IN_PROGRESS" || inv.status === "COMPLETED") throw new Error("INVALID_INVITATION_STATE");

  inv.status = "CANCELLED";
  return toInvitation(inv);
}

export function renewInvitation(invitationId: string, actorId: string, validForMinutes: number): Invitation | null {
  const inv = invitations.get(invitationId);
  if (!inv) return null;
  if (inv.hostId !== actorId) throw new Error("PERMISSION_DENIED");
  if (inv.renewed) throw new Error("ALREADY_RENEWED");
  if (inv.status !== "SCHEDULED") throw new Error("INVALID_INVITATION_STATE");
  if (new Date(inv.validUntil) <= new Date()) throw new Error("ALREADY_EXPIRED");

  const newValidUntil = addMinutes(new Date(), validForMinutes);
  inv.validUntil = newValidUntil.toISOString();
  inv.renewed = true;

  return toInvitation(inv);
}

export function rotateInvitationPass(invitationId: string, actorId: string, isGlobalAdmin: boolean): { guestPassToken: string; guestPassPath: string } | null {
  const inv = invitations.get(invitationId);
  if (!inv) return null;
  if (!isGlobalAdmin && inv.hostId !== actorId) throw new Error("PERMISSION_DENIED");
  if (inv.status !== "SCHEDULED" && inv.status !== "IN_PROGRESS") throw new Error("INVALID_INVITATION_STATE");

  guestPasses.delete(inv.guestPassTokenHash);
  const newToken = generateOpaqueToken();
  inv.guestPassToken = newToken;
  inv.guestPassTokenHash = hashToken(newToken);
  guestPasses.set(hashToken(newToken), {
    invitationId,
    tokenHash: hashToken(newToken),
    token: newToken,
  });

  return { guestPassToken: newToken, guestPassPath: "/pase/invitado" };
}

export function getGuestPassByToken(token: string): GuestPassRecord | null {
  return guestPasses.get(hashToken(token)) ?? null;
}

export function getGuestPassData(token: string): GuestPassData | null {
  const record = guestPasses.get(hashToken(token));
  if (!record) return null;
  const inv = invitations.get(record.invitationId);
  if (!inv) return null;
  const host = getUser(inv.hostId);
  const space = listSpaceRecords().find((s) => s.id === inv.spaceId);
  if (!host || !space) return null;

  return {
    guestName: `${inv.guest.firstName} ${inv.guest.lastName}`,
    spaceName: space.name,
    hostName: `${host.firstName} ${host.lastName}`,
    hostGroup: host.primaryGroupId ? getUser(host.primaryGroupId)?.primaryGroupId ?? "Grupo" : "Grupo",
    validUntil: inv.validUntil,
  };
}

export function generateMemberQRCredential(userId: string): QRCredential | null {
  const user = getUser(userId);
  if (!user) return null;

  const token = generateOpaqueToken();
  const expiresAt = addMinutes(new Date(), 1).toISOString();

  qrCredentials.set(hashToken(token), {
    token,
    tokenHash: hashToken(token),
    subjectType: "MEMBER",
    subjectId: userId,
    expiresAt,
    consumed: false,
  });

  return {
    qrToken: token,
    expiresAt,
    subjectType: "MEMBER",
  };
}

export function generateGuestQRCredential(invitationId: string): QRCredential | null {
  const inv = invitations.get(invitationId);
  if (!inv) return null;
  if (inv.status !== "SCHEDULED" && inv.status !== "IN_PROGRESS") return null;
  if (new Date(inv.validUntil) <= new Date()) return null;

  const host = getUser(inv.hostId);
  if (!host || !host.active) return null;

  const token = generateOpaqueToken();
  const expiresAt = addMinutes(new Date(), 1).toISOString();

  qrCredentials.set(hashToken(token), {
    token,
    tokenHash: hashToken(token),
    subjectType: "GUEST",
    subjectId: invitationId,
    expiresAt,
    consumed: false,
  });

  return {
    qrToken: token,
    expiresAt,
    subjectType: "GUEST",
  };
}

function validateAndConsumeQRToken(token: string, direction: AccessDirection): QRCredentialRecord | null {
  const record = qrCredentials.get(hashToken(token));
  if (!record) return null;
  if (record.consumed) throw new Error("QR_REUSED");
  if (new Date(record.expiresAt) <= new Date()) throw new Error("QR_EXPIRED");
  if (direction === "ENTRY" && record.subjectType === "MEMBER") {
    const existing = [...accessEvents.values()].find(
      (ae) => ae.subjectType === "MEMBER" && ae.subjectId === record.subjectId && ae.exitAt === null,
    );
    if (existing) throw new Error("ALREADY_INSIDE");
  }
  if (direction === "EXIT" && record.subjectType === "MEMBER") {
    const existing = [...accessEvents.values()].find(
      (ae) => ae.subjectType === "MEMBER" && ae.subjectId === record.subjectId && ae.exitAt === null,
    );
    if (!existing) throw new Error("NOT_INSIDE");
  }
  if (direction === "ENTRY" && record.subjectType === "GUEST") {
    const inv = invitations.get(record.subjectId);
    if (!inv || inv.status !== "SCHEDULED") throw new Error("INVITATION_NOT_VALID");
    if (new Date(inv.validUntil) <= new Date()) throw new Error("INVITATION_NOT_VALID");
    const host = getUser(inv.hostId);
    if (!host || !host.active) throw new Error("INVITATION_NOT_VALID");
    const existing = [...accessEvents.values()].find(
      (ae) => ae.subjectType === "GUEST" && ae.subjectId === record.subjectId && ae.exitAt === null,
    );
    if (existing) throw new Error("ALREADY_INSIDE");
  }
  if (direction === "EXIT" && record.subjectType === "GUEST") {
    const existing = [...accessEvents.values()].find(
      (ae) => ae.subjectType === "GUEST" && ae.subjectId === record.subjectId && ae.exitAt === null,
    );
    if (!existing) throw new Error("NOT_INSIDE");
  }

  record.consumed = true;
  record.consumedAt = nowIso();
  return record;
}

export function scanAccess(params: {
  qrToken: string;
  direction: AccessDirection;
  checkpointId: string;
}): AccessEvent {
  const record = validateAndConsumeQRToken(params.qrToken, params.direction);
  if (!record) throw new Error("QR_INVALID");

  const accessId = `A${String(accessIdCounter++).padStart(3, "0")}`;
  const occurredAt = nowIso();

  let subjectId: string;
  let displayName: string;
  let entryAt: string | null = null;
  let exitAt: string | null = null;
  let host: AccessEvent["host"] = null;

  if (record.subjectType === "MEMBER") {
    const user = getUser(record.subjectId);
    if (!user) throw new Error("USER_NOT_FOUND");
    subjectId = user.id;
    displayName = `${user.firstName} ${user.lastName}`;
    if (params.direction === "ENTRY") {
      entryAt = occurredAt;
    } else {
      const existing = [...accessEvents.values()].find(
        (ae) => ae.subjectType === "MEMBER" && ae.subjectId === record.subjectId && ae.exitAt === null,
      );
      entryAt = existing?.entryAt ?? occurredAt;
      exitAt = occurredAt;
    }
  } else {
    const inv = invitations.get(record.subjectId);
    if (!inv) throw new Error("INVITATION_NOT_FOUND");
    subjectId = inv.id;
    displayName = `${inv.guest.firstName} ${inv.guest.lastName}`;
    const hostUser = getUser(inv.hostId);
    host = hostUser
      ? {
          id: hostUser.id,
          displayName: `${hostUser.firstName} ${hostUser.lastName}`,
          groupId: hostUser.primaryGroupId ?? "",
        }
      : null;
    if (params.direction === "ENTRY") {
      entryAt = occurredAt;
      inv.status = "IN_PROGRESS";
      inv.entryAt = occurredAt;
    } else {
      const existing = [...accessEvents.values()].find(
        (ae) => ae.subjectType === "GUEST" && ae.subjectId === record.subjectId && ae.exitAt === null,
      );
      entryAt = existing?.entryAt ?? occurredAt;
      exitAt = occurredAt;
      inv.status = "COMPLETED";
      inv.exitAt = occurredAt;
    }
  }

  const accessEvent: AccessEventRecord = {
    accessId,
    subjectType: record.subjectType,
    subjectId,
    displayName,
    direction: params.direction,
    occurredAt,
    entryAt,
    exitAt,
    host,
  };

  accessEvents.set(accessId, accessEvent);
  return clone(accessEvent);
}

export function manualAccess(params: {
  subjectType: SubjectType;
  memberId?: string;
  invitationId?: string;
  direction: AccessDirection;
  checkpointId: string;
  reason: string;
}): AccessEvent {
  const accessId = `A${String(accessIdCounter++).padStart(3, "0")}`;
  const occurredAt = nowIso();

  let subjectId: string;
  let displayName: string;
  let entryAt: string | null = null;
  let exitAt: string | null = null;
  let host: AccessEvent["host"] = null;

  if (params.subjectType === "MEMBER") {
    if (!params.memberId) throw new Error("VALIDATION_ERROR");
    const user = getUser(params.memberId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (!user.active) throw new Error("ACCOUNT_INACTIVE");
    subjectId = user.id;
    displayName = `${user.firstName} ${user.lastName}`;

    if (params.direction === "ENTRY") {
      const existing = [...accessEvents.values()].find(
        (ae) => ae.subjectType === "MEMBER" && ae.subjectId === user.id && ae.exitAt === null,
      );
      if (existing) throw new Error("ALREADY_INSIDE");
      entryAt = occurredAt;
    } else {
      const existing = [...accessEvents.values()].find(
        (ae) => ae.subjectType === "MEMBER" && ae.subjectId === user.id && ae.exitAt === null,
      );
      if (!existing) throw new Error("NOT_INSIDE");
      entryAt = existing.entryAt;
      exitAt = occurredAt;
    }
  } else {
    if (!params.invitationId) throw new Error("VALIDATION_ERROR");
    const inv = invitations.get(params.invitationId);
    if (!inv) throw new Error("INVITATION_NOT_FOUND");

    if (params.direction === "ENTRY") {
      if (inv.status !== "SCHEDULED") throw new Error("INVITATION_NOT_VALID");
      if (new Date(inv.validUntil) <= new Date()) throw new Error("INVITATION_NOT_VALID");
      const hostUser = getUser(inv.hostId);
      if (!hostUser || !hostUser.active) throw new Error("INVITATION_NOT_VALID");
      const existing = [...accessEvents.values()].find(
        (ae) => ae.subjectType === "GUEST" && ae.subjectId === inv.id && ae.exitAt === null,
      );
      if (existing) throw new Error("ALREADY_INSIDE");
      entryAt = occurredAt;
      inv.status = "IN_PROGRESS";
      inv.entryAt = occurredAt;
    } else {
      const existing = [...accessEvents.values()].find(
        (ae) => ae.subjectType === "GUEST" && ae.subjectId === inv.id && ae.exitAt === null,
      );
      if (!existing) throw new Error("NOT_INSIDE");
      entryAt = existing.entryAt;
      exitAt = occurredAt;
      inv.status = "COMPLETED";
      inv.exitAt = occurredAt;
    }

    subjectId = inv.id;
    displayName = `${inv.guest.firstName} ${inv.guest.lastName}`;
    const hostUser = getUser(inv.hostId);
    host = hostUser
      ? {
          id: hostUser.id,
          displayName: `${hostUser.firstName} ${hostUser.lastName}`,
          groupId: hostUser.primaryGroupId ?? "",
        }
      : null;
  }

  const accessEvent: AccessEventRecord = {
    accessId,
    subjectType: params.subjectType,
    subjectId,
    displayName,
    direction: params.direction,
    occurredAt,
    entryAt,
    exitAt,
    host,
  };

  accessEvents.set(accessId, accessEvent);
  return clone(accessEvent);
}

function getAccessHost(event: AccessEvent): components["schemas"]["AccessHost"] {
  if (event.host) return event.host;
  const user = getUser(event.subjectId);
  return user
    ? { id: user.id, displayName: `${user.firstName} ${user.lastName}`, groupId: user.primaryGroupId }
    : { id: event.subjectId, displayName: event.displayName, groupId: "" };
}

export function getCurrentOccupancy(): components["schemas"]["CurrentOccupancy"] {
  const now = new Date();
  const items: components["schemas"]["OccupancyItem"][] = [];
  let totalMembers = 0;
  let totalGuests = 0;

  for (const event of accessEvents.values()) {
    if (event.exitAt === null) {
      if (event.subjectType === "MEMBER") {
        totalMembers += 1;
      } else {
        totalGuests += 1;
      }
      items.push({
        accessId: event.accessId,
        subjectType: event.subjectType,
        displayName: event.displayName,
        entryAt: event.entryAt ?? event.occurredAt,
        host: getAccessHost(event),
      });
    }
  }

  return {
    asOf: now.toISOString(),
    totalMembers,
    totalGuests,
    items,
  };
}

export function listAccessEvents(params: {
  subjectType?: SubjectType;
  subjectId?: string;
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}): { items: AccessEvent[]; page: number; pageSize: number; totalItems: number; totalPages: number } {
  let filtered = [...accessEvents.values()];

  if (params.subjectType) {
    filtered = filtered.filter((e) => e.subjectType === params.subjectType);
  }
  if (params.subjectId) {
    filtered = filtered.filter((e) => e.subjectId === params.subjectId);
  }
  if (params.from) {
    const fromDate = new Date(params.from);
    filtered = filtered.filter((e) => new Date(e.occurredAt) >= fromDate);
  }
  if (params.to) {
    const toDate = new Date(params.to);
    filtered = filtered.filter((e) => new Date(e.occurredAt) <= toDate);
  }

  filtered.sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

  const totalItems = filtered.length;
  const totalPages = Math.ceil(totalItems / params.pageSize);
  const start = (params.page - 1) * params.pageSize;
  const items = filtered.slice(start, start + params.pageSize).map(clone);

  return { items, page: params.page, pageSize: params.pageSize, totalItems, totalPages };
}

export function getMyAccessEvents(userId: string, params: { from?: string; to?: string; page: number; pageSize: number }): { items: AccessEvent[]; page: number; pageSize: number; totalItems: number; totalPages: number } {
  let filtered = [...accessEvents.values()].filter(
    (e) => e.subjectType === "MEMBER" && e.subjectId === userId,
  );

  if (params.from) {
    const fromDate = new Date(params.from);
    filtered = filtered.filter((e) => new Date(e.occurredAt) >= fromDate);
  }
  if (params.to) {
    const toDate = new Date(params.to);
    filtered = filtered.filter((e) => new Date(e.occurredAt) <= toDate);
  }

  filtered.sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

  const totalItems = filtered.length;
  const totalPages = Math.ceil(totalItems / params.pageSize);
  const start = (params.page - 1) * params.pageSize;
  const items = filtered.slice(start, start + params.pageSize).map(clone);

  return { items, page: params.page, pageSize: params.pageSize, totalItems, totalPages };
}

export function expireInvitationIfNeeded(invitationId: string): void {
  const inv = invitations.get(invitationId);
  if (inv && inv.status === "SCHEDULED" && new Date(inv.validUntil) <= new Date()) {
    inv.status = "EXPIRED";
  }
}