import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { handleAuthBffRequest } from "./auth-handler";
import { handleGroupMock } from "./group-mock";
import { getMockSession, resetAuthMockSessions } from "./auth-mock";
import { resetGroupMockState } from "./group-store";
import type { AllowedAuthPath, AllowedMethod, RouteParams } from "./allowlist";

const MOCK_ENV = {
  NODE_ENV: "test",
  API_MODE: "mock",
} as unknown as NodeJS.ProcessEnv;

function cookieHeaderFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

async function login(documentNumber: string, password: string): Promise<{ cookie: string; csrf: string }> {
  const response = await handleAuthBffRequest(
    new Request("http://localhost:3000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentNumber, password }),
    }),
    ["auth", "login"],
    { env: MOCK_ENV },
  );
  const payload = (await response.json()) as { csrfToken: string; requiresPasswordChange: boolean };
  const cookie = cookieHeaderFrom(response);
  if (payload.requiresPasswordChange) {
    await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/change-password", {
        method: "POST",
        headers: {
          Cookie: cookie,
          "X-CSRF-Token": payload.csrfToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          currentPassword: password,
          newPassword: "nueva-clave-segura-2026",
        }),
      }),
      ["auth", "change-password"],
      { env: MOCK_ENV },
    );
  }
  return { cookie, csrf: payload.csrfToken };
}

function groupRequest(
  path: AllowedAuthPath,
  method: AllowedMethod,
  params: RouteParams,
  session: { cookie: string; csrf: string },
  body?: unknown,
  query?: Record<string, string>,
): Request {
  const url = new URL(`http://localhost:3000/api/v1${path}`);
  for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value);
  return new Request(url, {
    method,
    headers: {
      Cookie: session.cookie,
      "X-CSRF-Token": session.csrf,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  process.env.MOCK_MEMBER_PASSWORD = "clave-temporal-segura";
  process.env.MOCK_ADMIN_PASSWORD = "temporal-admin-2026";
  process.env.MOCK_GROUP_ADMIN_PASSWORD = "grupo-admin-2026";
});

afterEach(() => {
  resetAuthMockSessions();
  resetGroupMockState();
  delete process.env.MOCK_MEMBER_PASSWORD;
  delete process.env.MOCK_ADMIN_PASSWORD;
  delete process.env.MOCK_GROUP_ADMIN_PASSWORD;
});

describe("group directory", () => {
  it("permite al superadmin listar usuarios y grupos", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const usersResponse = await handleGroupMock({
      request: groupRequest("/users", "GET", {}, session),
      route: { path: "/users", method: "GET", params: {} },
      requestId: "req_users",
    });
    const groupsResponse = await handleGroupMock({
      request: groupRequest("/groups", "GET", {}, session),
      route: { path: "/groups", method: "GET", params: {} },
      requestId: "req_groups",
    });
    expect(usersResponse.status).toBe(200);
    expect(groupsResponse.status).toBe(200);
    expect((await usersResponse.json()).totalItems).toBeGreaterThanOrEqual(4);
    expect((await groupsResponse.json()).totalItems).toBe(2);
  });

  it("limita al admin de grupo a su propio grupo y al miembro a su propio usuario", async () => {
    const admin = await login("1000000002", "grupo-admin-2026");
    const ownGroup = await handleGroupMock({
      request: groupRequest("/groups/{groupId}/memberships", "GET", { groupId: "G-AZUL" }, admin),
      route: { path: "/groups/{groupId}/memberships", method: "GET", params: { groupId: "G-AZUL" } },
      requestId: "req_own_group",
    });
    const otherGroup = await handleGroupMock({
      request: groupRequest("/groups/{groupId}/memberships", "GET", { groupId: "G-GLUD" }, admin),
      route: { path: "/groups/{groupId}/memberships", method: "GET", params: { groupId: "G-GLUD" } },
      requestId: "req_other_group",
    });
    const member = await login("20232020172", "clave-temporal-segura");
    const ownUser = await handleGroupMock({
      request: groupRequest("/users/{userId}", "GET", { userId: "U001" }, member),
      route: { path: "/users/{userId}", method: "GET", params: { userId: "U001" } },
      requestId: "req_own_user",
    });
    const otherUser = await handleGroupMock({
      request: groupRequest("/users/{userId}", "GET", { userId: "U002" }, member),
      route: { path: "/users/{userId}", method: "GET", params: { userId: "U002" } },
      requestId: "req_other_user",
    });
    expect(ownGroup.status).toBe(200);
    expect(otherGroup.status).toBe(403);
    expect(ownUser.status).toBe(200);
    expect(otherUser.status).toBe(403);
  });

  it("crea y desactiva un grupo con su primer administrador", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const created = await handleGroupMock({
      request: groupRequest("/groups", "POST", {}, session, {
        name: "Nuevo Grupo",
        description: "Grupo de prueba",
        initialAdminUserId: "U004",
      }),
      route: { path: "/groups", method: "POST", params: {} },
      requestId: "req_create_group",
    });
    expect(created.status).toBe(201);
    const group = (await created.json()) as { id: string; adminCount: number };
    expect(group.adminCount).toBe(1);

    const deactivated = await handleGroupMock({
      request: groupRequest("/groups/{groupId}", "PATCH", { groupId: group.id }, session, { active: false }),
      route: { path: "/groups/{groupId}", method: "PATCH", params: { groupId: group.id } },
      requestId: "req_deactivate_group",
    });
    expect(deactivated.status).toBe(200);
    expect((await deactivated.json()).active).toBe(false);
  });

  it("protege al último admin y el máximo de dos administradores", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const lastAdmin = await handleGroupMock({
      request: groupRequest("/groups/{groupId}/memberships/{userId}", "PATCH", { groupId: "G-GLUD", userId: "U002" }, session, {
        groupRole: "MEMBER",
        status: "SUSPENDED",
        period: "2026-3",
        reason: "Retiro temporal",
      }),
      route: { path: "/groups/{groupId}/memberships/{userId}", method: "PATCH", params: { groupId: "G-GLUD", userId: "U002" } },
      requestId: "req_last_admin",
    });
    expect(lastAdmin.status).toBe(409);
    expect((await lastAdmin.json()).code).toBe("LAST_GROUP_ADMIN_REQUIRED");

    const promoted = await handleGroupMock({
      request: groupRequest("/groups/{groupId}/memberships/{userId}", "PATCH", { groupId: "G-GLUD", userId: "U001" }, session, {
        groupRole: "GROUP_ADMIN",
        status: "ACTIVE",
        period: "2026-3",
        reason: "Segundo líder",
      }),
      route: { path: "/groups/{groupId}/memberships/{userId}", method: "PATCH", params: { groupId: "G-GLUD", userId: "U001" } },
      requestId: "req_promote",
    });
    expect(promoted.status).toBe(200);

    const thirdAdmin = await handleGroupMock({
      request: groupRequest("/groups/{groupId}/memberships", "POST", { groupId: "G-GLUD" }, session, {
        userId: "U004",
        groupRole: "GROUP_ADMIN",
        period: "2026-3",
      }),
      route: { path: "/groups/{groupId}/memberships", method: "POST", params: { groupId: "G-GLUD" } },
      requestId: "req_third_admin",
    });
    expect(thirdAdmin.status).toBe(409);
    expect((await thirdAdmin.json()).code).toBe("GROUP_ADMIN_LIMIT_EXCEEDED");
  });

  it("conserva historial y actualiza el rol de la sesión al cambiarlo", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const promoted = await handleGroupMock({
      request: groupRequest("/groups/{groupId}/memberships/{userId}", "PATCH", { groupId: "G-GLUD", userId: "U001" }, session, {
        groupRole: "GROUP_ADMIN",
        status: "ACTIVE",
        period: "2026-3",
        reason: "Segundo líder",
      }),
      route: { path: "/groups/{groupId}/memberships/{userId}", method: "PATCH", params: { groupId: "G-GLUD", userId: "U001" } },
      requestId: "req_history_role",
    });
    expect(promoted.status).toBe(200);
    expect(await promoted.json()).not.toHaveProperty("history");

    const historicalAdmins = await handleGroupMock({
      request: groupRequest(
        "/groups/{groupId}/administrators",
        "GET",
        { groupId: "G-GLUD" },
        session,
        undefined,
        { at: "2026-01-16T08:00:00Z" },
      ),
      route: { path: "/groups/{groupId}/administrators", method: "GET", params: { groupId: "G-GLUD" } },
      requestId: "req_historical_admins",
    });
    const currentAdmins = await handleGroupMock({
      request: groupRequest("/groups/{groupId}/administrators", "GET", { groupId: "G-GLUD" }, session),
      route: { path: "/groups/{groupId}/administrators", method: "GET", params: { groupId: "G-GLUD" } },
      requestId: "req_current_admins",
    });
    expect(((await historicalAdmins.json()) as { userId: string }[]).map((admin) => admin.userId)).toEqual(["U002"]);
    expect(((await currentAdmins.json()) as { userId: string }[]).map((admin) => admin.userId)).toEqual(["U001", "U002"]);

    const history = await handleGroupMock({
      request: groupRequest("/groups/{groupId}/memberships/{userId}/history", "GET", { groupId: "G-GLUD", userId: "U001" }, session),
      route: { path: "/groups/{groupId}/memberships/{userId}/history", method: "GET", params: { groupId: "G-GLUD", userId: "U001" } },
      requestId: "req_history",
    });
    expect(history.status).toBe(200);
    expect((await history.json()).length).toBeGreaterThanOrEqual(2);

    const memberSession = await login("20232020172", "clave-temporal-segura");
    const current = getMockSession(memberSession.cookie);
    expect(current?.memberships.find((membership) => membership.groupId === "G-GLUD")?.groupRole).toBe("GROUP_ADMIN");
  });

  it("rechaza reactivar una membresía cuando ya existe otra activa", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const suspended = await handleGroupMock({
      request: groupRequest("/groups/{groupId}/memberships/{userId}", "PATCH", { groupId: "G-GLUD", userId: "U001" }, session, {
        groupRole: "MEMBER",
        status: "SUSPENDED",
        reason: "Suspensión temporal",
      }),
      route: { path: "/groups/{groupId}/memberships/{userId}", method: "PATCH", params: { groupId: "G-GLUD", userId: "U001" } },
      requestId: "req_suspend_member",
    });
    expect(suspended.status).toBe(200);

    const created = await handleGroupMock({
      request: groupRequest("/groups/{groupId}/memberships", "POST", { groupId: "G-AZUL" }, session, {
        userId: "U001",
        groupRole: "MEMBER",
        period: "2026-3",
      }),
      route: { path: "/groups/{groupId}/memberships", method: "POST", params: { groupId: "G-AZUL" } },
      requestId: "req_other_active_membership",
    });
    expect(created.status).toBe(201);
    expect(await created.json()).not.toHaveProperty("history");

    const reactivated = await handleGroupMock({
      request: groupRequest("/groups/{groupId}/memberships/{userId}", "PATCH", { groupId: "G-GLUD", userId: "U001" }, session, {
        groupRole: "MEMBER",
        status: "ACTIVE",
        reason: "Reactivación",
      }),
      route: { path: "/groups/{groupId}/memberships/{userId}", method: "PATCH", params: { groupId: "G-GLUD", userId: "U001" } },
      requestId: "req_duplicate_active_membership",
    });
    expect(reactivated.status).toBe(409);
    expect((await reactivated.json()).code).toBe("MULTIPLE_ACTIVE_MEMBERSHIPS");
  });
});
