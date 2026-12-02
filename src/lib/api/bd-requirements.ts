import { apiClient } from "./client";

export interface BdUserSummary {
  id: string;
  documentNumber: string;
  firstName: string;
  lastName: string;
  email: string;
  globalRole: string;
  primaryGroupId: string | null;
  active: boolean;
  createdAt: string;
}

export interface BdPaginatedUsers {
  items: BdUserSummary[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface BdUserDetails {
  user: BdUserSummary;
  memberships: Array<Record<string, unknown>>;
  accesses: Array<Record<string, unknown>>;
  loans: Array<Record<string, unknown>>;
}

export interface GroupUtilizationReport {
  groupId: string;
  totalInventory: number;
  totalActiveLoans: number;
  overallPercentage: string;
  groups: Array<{
    groupId: string;
    name: string;
    totalInventory: number;
    activeLoans: number;
    percentage: string;
  }>;
}

export interface GroupsWithoutMembersAlert {
  groupsWithoutMembers: Array<{ groupId: string; name: string; createdAt: string }>;
}

export interface UsersWithoutGroupAlert {
  usersWithoutGroup: Array<{ userId: string; name: string; email: string }>;
}

export interface InactiveUsersAlert {
  inactiveUsers: Array<{ userId: string; name: string; email: string; membershipEnd: string }>;
}

export interface ActiveVisitsView {
  activeVisits: Array<Record<string, unknown>>;
  total: number;
}

export interface ActiveIncidentsView {
  activeIncidents: Array<Record<string, unknown>>;
  total: number;
}

export interface DbRoleResponse {
  message: string;
  role: string;
  note: string;
}

interface RawClient {
  request: (
    method: "get" | "post" | "patch" | "delete",
    path: string,
    options?: {
      params?: Record<string, unknown>;
      query?: Record<string, unknown>;
      body?: unknown;
    },
  ) => Promise<unknown>;
}

const raw = apiClient as unknown as RawClient;

export function searchUsers(query: string, pageSize = 20): Promise<BdPaginatedUsers> {
  return raw.request("get", "/users", { query: { query, pageSize } }) as Promise<BdPaginatedUsers>;
}

export function getUserDetails(userId: string): Promise<BdUserDetails> {
  return raw.request("get", "/users/{userId}/details", { params: { userId } }) as Promise<BdUserDetails>;
}

export function deleteUser(userId: string): Promise<BdUserSummary> {
  return raw.request("delete", "/users/{userId}", { params: { userId } }) as Promise<BdUserSummary>;
}

export function getGroupUtilization(): Promise<GroupUtilizationReport> {
  return raw.request("get", "/reports/group-utilization") as Promise<GroupUtilizationReport>;
}

export function getGroupsWithoutMembers(): Promise<GroupsWithoutMembersAlert> {
  return raw.request("get", "/alerts/groups-without-members") as Promise<GroupsWithoutMembersAlert>;
}

export function getUsersWithoutGroup(): Promise<UsersWithoutGroupAlert> {
  return raw.request("get", "/alerts/users-without-group") as Promise<UsersWithoutGroupAlert>;
}

export function getInactiveUsers(days: number): Promise<InactiveUsersAlert> {
  return raw.request("get", "/alerts/inactive-users", { query: { days } }) as Promise<InactiveUsersAlert>;
}

export function getActiveVisitsView(): Promise<ActiveVisitsView> {
  return raw.request("get", "/views/active-visits") as Promise<ActiveVisitsView>;
}

export function getActiveIncidentsView(): Promise<ActiveIncidentsView> {
  return raw.request("get", "/views/active-incidents") as Promise<ActiveIncidentsView>;
}

export function setDbRole(role: "rol_consulta" | "rol_operacion"): Promise<DbRoleResponse> {
  return raw.request("post", "/db/set-role", { query: { role } }) as Promise<DbRoleResponse>;
}

export function forceTransactionFailure(table: string, id: string): Promise<unknown> {
  return raw.request("post", "/test/transction-fail/{table}/{id}", { params: { table, id } }) as Promise<unknown>;
}

export function getHealthReady(): Promise<{ status: string; checks: Record<string, { status: string }> }> {
  return raw.request("get", "/health/ready") as Promise<{ status: string; checks: Record<string, { status: string }> }>;
}
