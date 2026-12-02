import type { components } from "@/lib/api/schema";
import { DEMO_USERS } from "./demo-fixtures";

export type User = components["schemas"]["User"];
export type Group = components["schemas"]["Group"];
export type Membership = components["schemas"]["Membership"];
export type MembershipSummary = components["schemas"]["MembershipSummary"];
export type GroupAdministrator = components["schemas"]["GroupAdministrator"];
export type MembershipHistorySegment = components["schemas"]["MembershipHistorySegment"];

type MembershipRecord = Membership & {
  history: MembershipHistorySegment[];
};

interface StoredUser extends User {
  temporaryPassword?: string;
  requiresPasswordChange?: boolean;
  password?: string;
}

interface GroupRecord {
  group: Group;
  memberships: MembershipRecord[];
}

const users = new Map<string, StoredUser>();
const groups = new Map<string, GroupRecord>();

function nowIso(): string {
  return new Date().toISOString();
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function createInitialUsers(): void {
  users.clear();
  for (const fixture of Object.values(DEMO_USERS)) {
    const storedUser: StoredUser = {
      ...clone(fixture.user),
      requiresPasswordChange: fixture.requiresPasswordChange,
    };
    users.set(fixture.user.id, storedUser);
  }
}

function createInitialGroups(): void {
  groups.clear();
  const glud: GroupRecord = {
    group: {
      id: "G-GLUD",
      name: "GLUD",
      description: "Grupo GNU/Linux de la Universidad Distrital",
      active: true,
      adminCount: 1,
      createdAt: "2026-01-15T08:00:00Z",
    },
    memberships: [
      {
        userId: "U001",
        groupId: "G-GLUD",
        groupRole: "MEMBER",
        status: "ACTIVE",
        period: "2026-3",
        fechaIngreso: "2026-01-15T08:00:00Z",
        fechaFin: null,
        history: [
          {
            groupRole: "MEMBER",
            status: "ACTIVE",
            period: "2026-3",
            fechaIngreso: "2026-01-15T08:00:00Z",
            fechaFin: null,
          },
        ],
      },
      {
        userId: "U002",
        groupId: "G-GLUD",
        groupRole: "GROUP_ADMIN",
        status: "ACTIVE",
        period: "2026-3",
        fechaIngreso: "2026-01-15T08:00:00Z",
        fechaFin: null,
        history: [
          {
            groupRole: "GROUP_ADMIN",
            status: "ACTIVE",
            period: "2026-3",
            fechaIngreso: "2026-01-15T08:00:00Z",
            fechaFin: null,
          },
        ],
      },
    ],
  };
  const azul: GroupRecord = {
    group: {
      id: "G-AZUL",
      name: "Azul",
      description: "Grupo de investigación y desarrollo abierto",
      active: true,
      adminCount: 1,
      createdAt: "2026-01-20T08:00:00Z",
    },
    memberships: [
      {
        userId: "U003",
        groupId: "G-AZUL",
        groupRole: "GROUP_ADMIN",
        status: "ACTIVE",
        period: "2026-3",
        fechaIngreso: "2026-01-20T08:00:00Z",
        fechaFin: null,
        history: [
          {
            groupRole: "GROUP_ADMIN",
            status: "ACTIVE",
            period: "2026-3",
            fechaIngreso: "2026-01-20T08:00:00Z",
            fechaFin: null,
          },
        ],
      },
    ],
  };
  groups.set(glud.group.id, glud);
  groups.set(azul.group.id, azul);
}

function seedState(): void {
  createInitialUsers();
  createInitialGroups();
}

seedState();

export function resetGroupMockState(): void {
  seedState();
}

export function getMembershipsForUser(userId: string): MembershipSummary[] {
  const memberships: MembershipSummary[] = [];
  for (const record of groups.values()) {
    const membership = record.memberships.find((item) => item.userId === userId);
    if (membership) {
      memberships.push({
        groupId: record.group.id,
        groupName: record.group.name,
        groupRole: membership.groupRole,
        status: membership.status,
      });
    }
  }
  return memberships;
}

function findMembershipRecord(groupId: string, userId: string): MembershipRecord | null {
  return groups.get(groupId)?.memberships.find((membership) => membership.userId === userId) ?? null;
}

function toMembership(record: MembershipRecord): Membership {
  return {
    userId: record.userId,
    groupId: record.groupId,
    groupRole: record.groupRole,
    status: record.status,
    period: record.period,
    fechaIngreso: record.fechaIngreso,
    fechaFin: record.fechaFin,
  };
}

function syncPrimaryGroup(userId: string): void {
  const user = users.get(userId);
  if (!user) return;
  const activeMembership = getMembershipsForUser(userId).find(
    (membership) => membership.status === "ACTIVE",
  );
  user.primaryGroupId = activeMembership?.groupId ?? "";
}

export function listUsers(params: {
  query?: string;
  role?: User["globalRole"];
  groupId?: string;
  active?: boolean;
}): User[] {
  const query = params.query?.trim().toLocaleLowerCase("es");
  return [...users.values()]
    .filter((user) => {
      if (params.role && user.globalRole !== params.role) return false;
      if (params.groupId && user.primaryGroupId !== params.groupId) return false;
      if (params.active !== undefined && user.active !== params.active) return false;
      if (!query) return true;
      return `${user.firstName} ${user.lastName} ${user.documentNumber} ${user.email}`
        .toLocaleLowerCase("es")
        .includes(query);
    })
    .map(toPublicUser);
}

function toPublicUser(user: StoredUser): User {
  const { temporaryPassword, requiresPasswordChange, password, ...publicUser } = user;
  void temporaryPassword;
  void requiresPasswordChange;
  void password;
  return publicUser;
}

export function getUser(userId: string): User | null {
  const user = users.get(userId);
  return user ? toPublicUser(user) : null;
}

export function getUserByDocumentNumber(documentNumber: string): User | null {
  for (const user of users.values()) {
    if (user.documentNumber === documentNumber) {
      return toPublicUser(user);
    }
  }
  return null;
}

export function updateUser(
  userId: string,
  payload: components["schemas"]["UpdateUserRequest"],
): User | null {
  const user = users.get(userId);
  if (!user) return null;
  const updated: StoredUser = { ...user, ...payload };
  users.set(userId, updated);
  return toPublicUser(updated);
}

export function listGroups(includeInactive = false): Group[] {
  return [...groups.values()]
    .map((record) => record.group)
    .filter((group) => includeInactive || group.active);
}

export function getGroup(groupId: string): Group | null {
  return groups.get(groupId)?.group ?? null;
}

function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-");
}

export function createGroup(
  payload: components["schemas"]["CreateGroupRequest"],
): Group {
  const name = payload.name.trim();
  const baseId = slugify(name) || "grupo";
  let id = `G-${baseId}`;
  let suffix = 2;
  while (groups.has(id)) {
    id = `G-${baseId}-${suffix}`;
    suffix += 1;
  }

  const admin = users.get(payload.initialAdminUserId);
  if (!admin) {
    throw new Error("INITIAL_ADMIN_NOT_FOUND");
  }
  if (getMembershipsForUser(admin.id).some((membership) => membership.status === "ACTIVE")) {
    throw new Error("MULTIPLE_ACTIVE_MEMBERSHIPS");
  }

  const createdAt = nowIso();
  const group: Group = {
    id,
    name,
    description: payload.description.trim(),
    active: true,
    adminCount: 1,
    createdAt,
  };
  const membership: MembershipRecord = {
    userId: admin.id,
    groupId: id,
    groupRole: "GROUP_ADMIN",
    status: "ACTIVE",
    period: "2026-3",
    fechaIngreso: createdAt,
    fechaFin: null,
    history: [
      {
        groupRole: "GROUP_ADMIN",
        status: "ACTIVE",
        period: "2026-3",
        fechaIngreso: createdAt,
        fechaFin: null,
      },
    ],
  };
  groups.set(id, { group, memberships: [membership] });
  syncPrimaryGroup(admin.id);
  return group;
}

export function updateGroup(
  groupId: string,
  payload: components["schemas"]["UpdateGroupRequest"],
): Group | null {
  const record = groups.get(groupId);
  if (!record) return null;
  if (payload.active === true && !record.group.active && record.group.adminCount < 1) {
    throw new Error("LAST_GROUP_ADMIN_REQUIRED");
  }
  if (payload.name !== undefined) record.group.name = payload.name.trim();
  if (payload.description !== undefined) record.group.description = payload.description.trim();
  if (payload.active !== undefined) record.group.active = payload.active;
  return record.group;
}

export function listAdministrators(groupId: string, at?: string): GroupAdministrator[] | null {
  const record = groups.get(groupId);
  if (!record) return null;
  const timestamp = at ? Date.parse(at) : Date.now();
  return record.memberships.flatMap((membership) => {
    const segment = membership.history.find(
      (item) =>
        item.groupRole === "GROUP_ADMIN" &&
        item.status === "ACTIVE" &&
        Date.parse(item.fechaIngreso) <= timestamp &&
        (item.fechaFin === null || Date.parse(item.fechaFin) > timestamp),
    );
    if (!segment) return [];
    const user = users.get(membership.userId);
    return [{
      userId: membership.userId,
      userName: user ? `${user.firstName} ${user.lastName}` : membership.userId,
      groupRole: segment.groupRole,
      since: segment.fechaIngreso,
    }];
  });
}

export function listMemberships(
  groupId: string,
  status?: Membership["status"],
): Membership[] | null {
  const record = groups.get(groupId);
  if (!record) return null;
  return record.memberships
    .filter((membership) => !status || membership.status === status)
    .map(toMembership);
}

export function getMembership(groupId: string, userId: string): Membership | null {
  const membership = findMembershipRecord(groupId, userId);
  return membership ? toMembership(membership) : null;
}

function syncAdminCount(record: GroupRecord): void {
  record.group.adminCount = record.memberships.filter(
    (membership) => membership.groupRole === "GROUP_ADMIN" && membership.status === "ACTIVE",
  ).length;
}

export function createMembership(
  groupId: string,
  payload: components["schemas"]["CreateMembershipRequest"],
): Membership {
  const record = groups.get(groupId);
  if (!record) throw new Error("GROUP_NOT_FOUND");
  if (!record.group.active) throw new Error("GROUP_INACTIVE");
  const user = users.get(payload.userId);
  if (!user) throw new Error("USER_NOT_FOUND");
  if (getMembershipsForUser(user.id).some((membership) => membership.status === "ACTIVE")) {
    throw new Error("MULTIPLE_ACTIVE_MEMBERSHIPS");
  }

  const existing = record.memberships.find((membership) => membership.userId === user.id);
  if (existing && existing.status === "ACTIVE") {
    throw new Error("MULTIPLE_ACTIVE_MEMBERSHIPS");
  }
  if (payload.groupRole === "GROUP_ADMIN" && record.group.adminCount >= 2) {
    throw new Error("GROUP_ADMIN_LIMIT_EXCEEDED");
  }

  const createdAt = nowIso();
  const membership: MembershipRecord = existing ?? {
    userId: user.id,
    groupId,
    groupRole: payload.groupRole,
    status: "ACTIVE",
    period: payload.period,
    fechaIngreso: createdAt,
    fechaFin: null,
    history: [],
  };
  const previous = membership.history[membership.history.length - 1];
  if (previous && previous.fechaFin === null) previous.fechaFin = createdAt;
  Object.assign(membership, {
    groupRole: payload.groupRole,
    status: "ACTIVE",
    period: payload.period,
    fechaIngreso: createdAt,
    fechaFin: null,
  });
  membership.history.push({
    groupRole: payload.groupRole,
    status: "ACTIVE",
    period: payload.period,
    fechaIngreso: createdAt,
    fechaFin: null,
  });
  if (!existing) record.memberships.push(membership);
  syncPrimaryGroup(user.id);
  syncAdminCount(record);
  return toMembership(membership);
}

export function updateMembership(
  groupId: string,
  userId: string,
  payload: components["schemas"]["UpdateMembershipRequest"],
): Membership | null {
  const record = groups.get(groupId);
  const membership = record?.memberships.find((item) => item.userId === userId);
  if (!record || !membership) return null;

  const wasActiveAdmin = membership.groupRole === "GROUP_ADMIN" && membership.status === "ACTIVE";
  const staysActiveAdmin = wasActiveAdmin && payload.groupRole === "GROUP_ADMIN" && payload.status === "ACTIVE";
  const becomesActiveAdmin = payload.groupRole === "GROUP_ADMIN" && payload.status === "ACTIVE";
  if (becomesActiveAdmin && !staysActiveAdmin && record.group.adminCount >= 2) {
    throw new Error("GROUP_ADMIN_LIMIT_EXCEEDED");
  }
  if (wasActiveAdmin && !staysActiveAdmin && record.group.active && record.group.adminCount <= 1) {
    throw new Error("LAST_GROUP_ADMIN_REQUIRED");
  }
  if (
    payload.status === "ACTIVE" &&
    membership.status !== "ACTIVE" &&
    getMembershipsForUser(userId).some((item) => item.status === "ACTIVE")
  ) {
    throw new Error("MULTIPLE_ACTIVE_MEMBERSHIPS");
  }

  const changedAt = nowIso();
  const previous = membership.history[membership.history.length - 1];
  if (previous && previous.fechaFin === null) previous.fechaFin = changedAt;
  Object.assign(membership, {
    groupRole: payload.groupRole,
    status: payload.status,
    period: membership.period,
    fechaIngreso: changedAt,
    fechaFin: payload.status === "ENDED" ? changedAt : null,
  });
  membership.history.push({
    groupRole: payload.groupRole,
    status: payload.status,
    period: membership.period,
    fechaIngreso: changedAt,
    fechaFin: payload.status === "ENDED" ? changedAt : null,
  });
  syncPrimaryGroup(userId);
  syncAdminCount(record);
  return toMembership(membership);
}

export function getMembershipHistory(
  groupId: string,
  userId: string,
): MembershipHistorySegment[] | null {
  const membership = findMembershipRecord(groupId, userId);
  return membership ? membership.history : null;
}

export function createUser(
  payload: components["schemas"]["CreateUserRequest"],
): User {
  const existingByDocument = [...users.values()].find(
    (user) => user.documentNumber === payload.documentNumber,
  );
  if (existingByDocument) {
    throw new Error("USER_DOCUMENT_EXISTS");
  }
  const existingByEmail = [...users.values()].find(
    (user) => user.email === payload.email,
  );
  if (existingByEmail) {
    throw new Error("USER_EMAIL_EXISTS");
  }

  const baseId = `U${String(users.size + 1).padStart(4, "0")}`;
  let id = baseId;
  let suffix = 2;
  while (users.has(id)) {
    id = `${baseId}-${suffix}`;
    suffix += 1;
  }

  const createdAt = nowIso();
  const storedUser: StoredUser = {
    id,
    documentNumber: payload.documentNumber,
    firstName: payload.firstName.trim(),
    lastName: payload.lastName.trim(),
    email: payload.email.trim(),
    globalRole: payload.globalRole,
    primaryGroupId: payload.primaryGroupId,
    active: true,
    createdAt,
    temporaryPassword: payload.temporaryPassword,
    requiresPasswordChange: true,
  };
  users.set(id, storedUser);
  return toPublicUser(storedUser);
}

export function deactivateUser(userId: string): User | null {
  const user = users.get(userId);
  if (!user) return null;
  if (!user.active) return toPublicUser(user);
  const updated: StoredUser = { ...user, active: false };
  users.set(userId, updated);
  return toPublicUser(updated);
}

export function reactivateUser(userId: string): User | null {
  const user = users.get(userId);
  if (!user) return null;
  if (user.active) return toPublicUser(user);
  const updated: StoredUser = { ...user, active: true };
  users.set(userId, updated);
  return toPublicUser(updated);
}

export function resetUserPassword(userId: string): void {
  const user = users.get(userId);
  if (!user) return;
  const temporaryPassword = generateTemporaryPassword();
  user.temporaryPassword = temporaryPassword;
  user.password = undefined;
  user.requiresPasswordChange = true;
  users.set(userId, user);
}

export function getUserTemporaryPassword(userId: string): string | undefined {
  return users.get(userId)?.temporaryPassword;
}

export function clearUserTemporaryPassword(userId: string): void {
  const user = users.get(userId);
  if (user) {
    user.temporaryPassword = undefined;
    user.requiresPasswordChange = false;
    users.set(userId, user);
  }
}

export function setUserRequiresPasswordChange(userId: string, value: boolean): void {
  const user = users.get(userId);
  if (user) {
    user.requiresPasswordChange = value;
    users.set(userId, user);
  }
}

function generateTemporaryPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let result = "";
  const values = crypto.getRandomValues(new Uint32Array(16));
  for (const value of values) {
    result += chars.charAt(value % chars.length);
  }
  return result;
}

export function setUserPassword(userId: string, password: string): void {
  const user = users.get(userId);
  if (user) {
    user.password = password;
    user.temporaryPassword = undefined;
    user.requiresPasswordChange = false;
    users.set(userId, user);
  }
}

export function getUserPassword(userId: string): string | undefined {
  return users.get(userId)?.password;
}
