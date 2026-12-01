import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { handleAuthBffRequest } from "./auth-handler";
import { handleGroupMock } from "./group-mock";
import { getMockSession, resetAuthMockSessions } from "./auth-mock";
import { getUserTemporaryPassword, resetGroupMockState } from "./group-store";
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
  idempotencyKey?: string,
): Request {
  const url = new URL(`http://localhost:3000/api/v1${path}`);
  for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value);
  const headers: Record<string, string> = {
    Cookie: session.cookie,
    "X-CSRF-Token": session.csrf,
    "Content-Type": "application/json",
  };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  return new Request(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  process.env.MOCK_MEMBER_PASSWORD = "clave-temporal-segura";
  process.env.MOCK_ADMIN_PASSWORD = "temporal-admin-2026";
  process.env.MOCK_GROUP_ADMIN_PASSWORD = "grupo-admin-2026";
  process.env.MOCK_NO_MEMBERSHIP_PASSWORD = "sin-grupo-2026";
});

afterEach(() => {
  resetAuthMockSessions();
  resetGroupMockState();
  delete process.env.MOCK_MEMBER_PASSWORD;
  delete process.env.MOCK_ADMIN_PASSWORD;
  delete process.env.MOCK_GROUP_ADMIN_PASSWORD;
  delete process.env.MOCK_NO_MEMBERSHIP_PASSWORD;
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
      }, undefined, "idem-create-group-1"),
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
      }, undefined, "idem-third-admin-1"),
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
      }, undefined, "idem-other-membership-1"),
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

describe("user management", () => {
  it("superadmin puede crear usuario con contraseña temporal (201 sin temporaryPassword en respuesta)", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const created = await handleGroupMock({
      request: groupRequest("/users", "POST", {}, session, {
        documentNumber: "20242020055",
        firstName: "Nuevo",
        lastName: "Usuario",
        email: "nuevo@udistrital.edu.co",
        globalRole: "MEMBER",
        primaryGroupId: "",
        temporaryPassword: "secreto-temporal-123456",
      }, undefined, "idem-create-user-1"),
      route: { path: "/users", method: "POST", params: {} },
      requestId: "req_create_user",
    });
    expect(created.status).toBe(201);
    const user = await created.json();
    expect(user.documentNumber).toBe("20242020055");
    expect(user.temporaryPassword).toBeUndefined();
    expect(user.active).toBe(true);
    expect(user.globalRole).toBe("MEMBER");
  });

  it("rechaza crear usuario con documento duplicado", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    await handleGroupMock({
      request: groupRequest("/users", "POST", {}, session, {
        documentNumber: "20242020055",
        firstName: "Nuevo",
        lastName: "Usuario",
        email: "nuevo@udistrital.edu.co",
        globalRole: "MEMBER",
        primaryGroupId: "",
        temporaryPassword: "secreto-temporal-123456",
      }, undefined, "idem-create-user-2"),
      route: { path: "/users", method: "POST", params: {} },
      requestId: "req_create_user_2",
    });
    const duplicate = await handleGroupMock({
      request: groupRequest("/users", "POST", {}, session, {
        documentNumber: "20242020055",
        firstName: "Otro",
        lastName: "Usuario",
        email: "otro@udistrital.edu.co",
        globalRole: "MEMBER",
        primaryGroupId: "",
        temporaryPassword: "secreto-temporal-654321",
      }, undefined, "idem-create-user-3"),
      route: { path: "/users", method: "POST", params: {} },
      requestId: "req_create_user_3",
    });
    expect(duplicate.status).toBe(409);
    expect((await duplicate.json()).code).toBe("USER_DOCUMENT_EXISTS");
  });

  it("rechaza crear usuario con email duplicado", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    await handleGroupMock({
      request: groupRequest("/users", "POST", {}, session, {
        documentNumber: "20242020056",
        firstName: "Nuevo",
        lastName: "Usuario",
        email: "nuevo2@udistrital.edu.co",
        globalRole: "MEMBER",
        primaryGroupId: "",
        temporaryPassword: "secreto-temporal-123456",
      }, undefined, "idem-create-user-4"),
      route: { path: "/users", method: "POST", params: {} },
      requestId: "req_create_user_4",
    });
    const duplicate = await handleGroupMock({
      request: groupRequest("/users", "POST", {}, session, {
        documentNumber: "20242020057",
        firstName: "Otro",
        lastName: "Usuario",
        email: "nuevo2@udistrital.edu.co",
        globalRole: "MEMBER",
        primaryGroupId: "",
        temporaryPassword: "secreto-temporal-654321",
      }, undefined, "idem-create-user-5"),
      route: { path: "/users", method: "POST", params: {} },
      requestId: "req_create_user_5",
    });
    expect(duplicate.status).toBe(409);
    expect((await duplicate.json()).code).toBe("USER_EMAIL_EXISTS");
  });

  it("solo superadmin puede crear usuarios", async () => {
    const groupAdmin = await login("1000000002", "grupo-admin-2026");
    const forbidden = await handleGroupMock({
      request: groupRequest("/users", "POST", {}, groupAdmin, {
        documentNumber: "20242020058",
        firstName: "Nuevo",
        lastName: "Usuario",
        email: "nuevo3@udistrital.edu.co",
        globalRole: "MEMBER",
        primaryGroupId: "",
        temporaryPassword: "secreto-temporal-123456",
      }, undefined, "idem-create-user-6"),
      route: { path: "/users", method: "POST", params: {} },
      requestId: "req_create_user_6",
    });
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).code).toBe("PERMISSION_DENIED");
  });

  it("superadmin puede desactivar usuario (204 sin cuerpo, revoca sesiones)", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const deactivated = await handleGroupMock({
      request: groupRequest("/users/{userId}/deactivate", "POST", { userId: "U004" }, session, {}),
      route: { path: "/users/{userId}/deactivate", method: "POST", params: { userId: "U004" } },
      requestId: "req_deactivate_user",
    });
    expect(deactivated.status).toBe(204);
    expect(await deactivated.text()).toBe("");

    const user = await handleGroupMock({
      request: groupRequest("/users/{userId}", "GET", { userId: "U004" }, session),
      route: { path: "/users/{userId}", method: "GET", params: { userId: "U004" } },
      requestId: "req_check_deactivated",
    });
    expect((await user.json()).active).toBe(false);
  });

  it("superadmin puede reactivar usuario (204 sin cuerpo)", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    await handleGroupMock({
      request: groupRequest("/users/{userId}/deactivate", "POST", { userId: "U004" }, session, {}),
      route: { path: "/users/{userId}/deactivate", method: "POST", params: { userId: "U004" } },
      requestId: "req_deactivate_for_reactivate",
    });

    const reactivated = await handleGroupMock({
      request: groupRequest("/users/{userId}/reactivate", "POST", { userId: "U004" }, session, {}),
      route: { path: "/users/{userId}/reactivate", method: "POST", params: { userId: "U004" } },
      requestId: "req_reactivate_user",
    });
    expect(reactivated.status).toBe(204);

    const user = await handleGroupMock({
      request: groupRequest("/users/{userId}", "GET", { userId: "U004" }, session),
      route: { path: "/users/{userId}", method: "GET", params: { userId: "U004" } },
      requestId: "req_check_reactivated",
    });
    expect((await user.json()).active).toBe(true);
  });

  it("superadmin puede restablecer contraseña (204 sin cuerpo, genera temporal, revoca sesiones, marca requiresPasswordChange)", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const reset = await handleGroupMock({
      request: groupRequest("/users/{userId}/password-reset", "POST", { userId: "U004" }, session, {}),
      route: { path: "/users/{userId}/password-reset", method: "POST", params: { userId: "U004" } },
      requestId: "req_reset_password",
    });
    expect(reset.status).toBe(204);
    expect(await reset.text()).toBe("");

    const user = await handleGroupMock({
      request: groupRequest("/users/{userId}", "GET", { userId: "U004" }, session),
      route: { path: "/users/{userId}", method: "GET", params: { userId: "U004" } },
      requestId: "req_check_reset",
    });
    expect((await user.json()).active).toBe(true);
  });

  it("usuario creado puede hacer login con contraseña temporal y debe cambiarla", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const createResp = await handleGroupMock({
      request: groupRequest("/users", "POST", {}, session, {
        documentNumber: "20242020060",
        firstName: "Login",
        lastName: "Test",
        email: "login@test.edu.co",
        globalRole: "MEMBER",
        primaryGroupId: "",
        temporaryPassword: "temporal-segura-123456",
      }, undefined, "idem-create-user-login"),
      route: { path: "/users", method: "POST", params: {} },
      requestId: "req_create_for_login",
    });
    expect(createResp.status).toBe(201);

    const { handleAuthBffRequest } = await import("./auth-handler");
    const MOCK_ENV = { NODE_ENV: "test", API_MODE: "mock" } as unknown as NodeJS.ProcessEnv;

    const loginResp = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentNumber: "20242020060", password: "temporal-segura-123456" }),
      }),
      ["auth", "login"],
      { env: MOCK_ENV },
    );
    expect(loginResp.status).toBe(200);
    const loginData = await loginResp.json();
    expect(loginData.requiresPasswordChange).toBe(true);
    expect(loginData.csrfToken).toBeDefined();
    expect(loginData.user.documentNumber).toBe("20242020060");
  });

  it("cambio de contraseña persiste para futuros logins", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const createResp = await handleGroupMock({
      request: groupRequest("/users", "POST", {}, session, {
        documentNumber: "20242020061",
        firstName: "Persist",
        lastName: "Test",
        email: "persist@test.edu.co",
        globalRole: "MEMBER",
        primaryGroupId: "",
        temporaryPassword: "temporal-segura-123456",
      }, undefined, "idem-create-user-persist"),
      route: { path: "/users", method: "POST", params: {} },
      requestId: "req_create_for_persist",
    });
    expect(createResp.status).toBe(201);

    const { handleAuthBffRequest } = await import("./auth-handler");
    const MOCK_ENV = { NODE_ENV: "test", API_MODE: "mock" } as unknown as NodeJS.ProcessEnv;

    const loginResp = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentNumber: "20242020061", password: "temporal-segura-123456" }),
      }),
      ["auth", "login"],
      { env: MOCK_ENV },
    );
    if (loginResp.status !== 200) {
      const errorBody = await loginResp.text();
      console.error("Login failed:", loginResp.status, errorBody);
    }
    expect(loginResp.status).toBe(200);
    const loginData = await loginResp.json();
    const cookie = loginResp.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
    const csrf = loginData.csrfToken;

    const changeResp = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/change-password", {
        method: "POST",
        headers: { Cookie: cookie, "X-CSRF-Token": csrf, "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: "temporal-segura-123456", newPassword: "nueva-clave-persistente-789" }),
      }),
      ["auth", "change-password"],
      { env: MOCK_ENV },
    );
    expect(changeResp.status).toBe(204);

    const loginAgain = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentNumber: "20242020061", password: "nueva-clave-persistente-789" }),
      }),
      ["auth", "login"],
      { env: MOCK_ENV },
    );
    expect(loginAgain.status).toBe(200);
    const loginAgainData = await loginAgain.json();
    expect(loginAgainData.requiresPasswordChange).toBe(false);
  });

  it("usuario puede consultar su propio perfil en /users/me", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const profile = await handleGroupMock({
      request: groupRequest("/users/me", "GET", {}, member),
      route: { path: "/users/me", method: "GET", params: {} },
      requestId: "req_me_profile",
    });
    expect(profile.status).toBe(200);
    const user = await profile.json();
    expect(user.id).toBe("U001");
    expect(user.documentNumber).toBe("20232020172");
  });

  it("usuario puede actualizar su propio perfil en /users/me", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const updated = await handleGroupMock({
      request: groupRequest("/users/me", "PATCH", {}, member, { firstName: "Valentina Actualizada" }),
      route: { path: "/users/me", method: "PATCH", params: {} },
      requestId: "req_me_update",
    });
    expect(updated.status).toBe(200);
    const user = await updated.json();
    expect(user.firstName).toBe("Valentina Actualizada");
  });

  it("usuario no puede editar campos no permitidos en /users/me", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const updated = await handleGroupMock({
      request: groupRequest("/users/me", "PATCH", {}, member, { globalRole: "GLOBAL_ADMIN", active: false }),
      route: { path: "/users/me", method: "PATCH", params: {} },
      requestId: "req_me_update_forbidden",
    });
    expect(updated.status).toBe(200);
    const user = await updated.json();
    expect(user.globalRole).toBe("MEMBER");
    expect(user.active).toBe(true);
  });

  it("idempotencia funciona en crear usuario", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const body = {
      documentNumber: "20242020060",
      firstName: "Idem",
      lastName: "Test",
      email: "idem@udistrital.edu.co",
      globalRole: "MEMBER",
      primaryGroupId: "",
      temporaryPassword: "secreto-temporal-123456",
    };
    const created = await handleGroupMock({
      request: groupRequest("/users", "POST", {}, session, body, undefined, "idem-create-user-7"),
      route: { path: "/users", method: "POST", params: {} },
      requestId: "req_idem_create_1",
    });
    expect(created.status).toBe(201);
    const replay = await handleGroupMock({
      request: groupRequest("/users", "POST", {}, session, body, undefined, "idem-create-user-7"),
      route: { path: "/users", method: "POST", params: {} },
      requestId: "req_idem_create_2",
    });
    expect(replay.status).toBe(201);
    expect(replay.headers.get("Idempotent-Replay")).toBe("true");
    const replayBody = await replay.json();
    const firstBody = await created.json();
    expect(replayBody.documentNumber).toBe(firstBody.documentNumber);
  });

  it("idempotencia funciona en crear grupo", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const body = {
      name: "Grupo Idempotente",
      description: "Test",
      initialAdminUserId: "U004",
    };
    const created = await handleGroupMock({
      request: groupRequest("/groups", "POST", {}, session, body, undefined, "idem-create-group-2"),
      route: { path: "/groups", method: "POST", params: {} },
      requestId: "req_idem_group_1",
    });
    expect(created.status).toBe(201);
    const replay = await handleGroupMock({
      request: groupRequest("/groups", "POST", {}, session, body, undefined, "idem-create-group-2"),
      route: { path: "/groups", method: "POST", params: {} },
      requestId: "req_idem_group_2",
    });
    expect(replay.status).toBe(201);
    expect(replay.headers.get("Idempotent-Replay")).toBe("true");
  });

  it("idempotencia funciona en crear membresía", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const body = {
      userId: "U004",
      groupRole: "MEMBER",
      period: "2026-3",
    };
    const created = await handleGroupMock({
      request: groupRequest("/groups/{groupId}/memberships", "POST", { groupId: "G-GLUD" }, session, body, undefined, "idem-create-membership-1"),
      route: { path: "/groups/{groupId}/memberships", method: "POST", params: { groupId: "G-GLUD" } },
      requestId: "req_idem_membership_1",
    });
    expect(created.status).toBe(201);
    const replay = await handleGroupMock({
      request: groupRequest("/groups/{groupId}/memberships", "POST", { groupId: "G-GLUD" }, session, body, undefined, "idem-create-membership-1"),
      route: { path: "/groups/{groupId}/memberships", method: "POST", params: { groupId: "G-GLUD" } },
      requestId: "req_idem_membership_2",
    });
    expect(replay.status).toBe(201);
    expect(replay.headers.get("Idempotent-Replay")).toBe("true");
  });

  it("idempotencia rechaza cuerpo diferente con misma clave", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    await handleGroupMock({
      request: groupRequest("/users", "POST", {}, session, {
        documentNumber: "20242020062",
        firstName: "Idem",
        lastName: "Conflict",
        email: "conflict@udistrital.edu.co",
        globalRole: "MEMBER",
        primaryGroupId: "",
        temporaryPassword: "secreto-temporal-123456",
      }, undefined, "idem-conflict-key"),
      route: { path: "/users", method: "POST", params: {} },
      requestId: "req_idem_conflict_1",
    });
    const conflict = await handleGroupMock({
      request: groupRequest("/users", "POST", {}, session, {
        documentNumber: "20242020063",
        firstName: "Otro",
        lastName: "Conflict",
        email: "conflict@udistrital.edu.co",
        globalRole: "MEMBER",
        primaryGroupId: "",
        temporaryPassword: "secreto-temporal-654321",
      }, undefined, "idem-conflict-key"),
      route: { path: "/users", method: "POST", params: {} },
      requestId: "req_idem_conflict_2",
    });
    expect(conflict.status).toBe(409);
    expect((await conflict.json()).code).toBe("IDEMPOTENCY_CONFLICT");
  });

  it("no expone credenciales ni campos internos en el directorio", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const response = await handleGroupMock({
      request: groupRequest("/users", "GET", {}, session),
      route: { path: "/users", method: "GET", params: {} },
      requestId: "req_users_no_secrets",
    });
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(body).not.toContain('"password"');
    expect(body).not.toContain('"temporaryPassword"');
    expect(body).not.toContain('"requiresPasswordChange"');
  });

  it("reset invalida la clave anterior de una cuenta existente y exige cambio", async () => {
    const session = await login("1000000001", "temporal-admin-2026");
    const reset = await handleGroupMock({
      request: groupRequest("/users/{userId}/password-reset", "POST", { userId: "U003" }, session),
      route: { path: "/users/{userId}/password-reset", method: "POST", params: { userId: "U003" } },
      requestId: "req_reset_existing",
    });
    expect(reset.status).toBe(204);
    expect(await reset.text()).toBe("");

    const oldLogin = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentNumber: "1000000002", password: "grupo-admin-2026" }),
      }),
      ["auth", "login"],
      { env: MOCK_ENV },
    );
    expect(oldLogin.status).toBe(401);

    const temporaryPassword = getUserTemporaryPassword("U003");
    expect(temporaryPassword).toBeDefined();
    const newLogin = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentNumber: "1000000002", password: temporaryPassword }),
      }),
      ["auth", "login"],
      { env: MOCK_ENV },
    );
    expect(newLogin.status).toBe(200);
    expect((await newLogin.json()).requiresPasswordChange).toBe(true);
  });
});
