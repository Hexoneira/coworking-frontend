import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { handleAuthBffRequest } from "./auth-handler";
import { handleAccessMock } from "./access-mock";
import { resetAuthMockSessions } from "./auth-mock";
import { resetAccessMockState, listInvitationRecords, listAccessEventRecords } from "./access-store";
import { resetMockIdempotency } from "./mock-idempotency";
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

function accessRequest(
  path: AllowedAuthPath,
  method: AllowedMethod,
  params: RouteParams,
  session: { cookie: string; csrf: string },
  body?: unknown,
  query?: Record<string, string>,
  idempotencyKey?: string,
  bearerToken?: string,
): Request {
  if (
    ["/invitations", "/access-events/scan", "/access-events/manual"].includes(path) &&
    method === "POST" &&
    idempotencyKey === undefined
  ) {
    idempotencyKey = crypto.randomUUID();
  }
  const url = new URL(`http://localhost:3000/api/v1${path}`);
  for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value);
  const headers: Record<string, string> = {
    Cookie: session.cookie,
    "X-CSRF-Token": session.csrf,
    "Content-Type": "application/json",
  };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  if (bearerToken) headers["Authorization"] = `Bearer ${bearerToken}`;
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
});

afterEach(() => {
  resetAuthMockSessions();
  resetAccessMockState();
  resetMockIdempotency();
  resetGroupMockState();
  delete process.env.MOCK_MEMBER_PASSWORD;
  delete process.env.MOCK_ADMIN_PASSWORD;
  delete process.env.MOCK_GROUP_ADMIN_PASSWORD;
});

describe("handleAccessMock - Invitations Owner permissions", () => {
  it("permite a un miembro crear una invitación", async () => {
    const session = await login("20232020172", "clave-temporal-segura");

    const res = await handleAccessMock({
      request: accessRequest(
        "/invitations",
        "POST",
        {},
        session,
        {
          guest: {
            documentNumber: "9999999999",
            firstName: "Test",
            lastName: "Guest",
            email: "test@example.com",
            phone: "3000000000",
          },
          spaceId: "ESP01",
          purpose: "Visita de prueba",
          validForMinutes: 60,
        },
      ),
      route: { path: "/invitations", method: "POST", params: {} },
      requestId: "test-req-1",
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.invitation).toBeDefined();
    expect(data.guestPassToken).toBeDefined();
    expect(data.guestPassPath).toBe("/pase/invitado");
  });

  it("bloquea creación si el anfitrión ya tiene invitación abierta", async () => {
    const session = await login("20232020172", "clave-temporal-segura");

    await handleAccessMock({
      request: accessRequest(
        "/invitations",
        "POST",
        {},
        session,
        {
          guest: {
            documentNumber: "9999999999",
            firstName: "Test",
            lastName: "Guest",
            email: "test@example.com",
            phone: "3000000000",
          },
          spaceId: "ESP01",
          purpose: "Primera visita",
          validForMinutes: 60,
        },
      ),
      route: { path: "/invitations", method: "POST", params: {} },
      requestId: "test-req-2",
    });

    const res = await handleAccessMock({
      request: accessRequest(
        "/invitations",
        "POST",
        {},
        session,
        {
          guest: {
            documentNumber: "8888888888",
            firstName: "Otro",
            lastName: "Invitado",
            email: "otro@example.com",
            phone: "3001111111",
          },
          spaceId: "ESP01",
          purpose: "Segunda visita",
          validForMinutes: 60,
        },
      ),
      route: { path: "/invitations", method: "POST", params: {} },
      requestId: "test-req-3",
    });

    expect(res.status).toBe(409);
    const data = await res.json();
    expect(data.code).toBe("ACTIVE_GUEST_LIMIT");
  });
});

describe("handleAccessMock - QR Credentials Member", () => {
  it("genera credencial QR para miembro con membresía activa", async () => {
    const session = await login("20232020172", "clave-temporal-segura");

    const res = await handleAccessMock({
      request: accessRequest("/users/me/access-credential", "POST", {}, session),
      route: { path: "/users/me/access-credential", method: "POST", params: {} },
      requestId: "test-req-4",
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.qrToken).toBeDefined();
    expect(data.expiresAt).toBeDefined();
    expect(data.subjectType).toBe("MEMBER");
  });
});

describe("handleAccessMock - Access Events Scan", () => {
  it("registra entrada de miembro con QR válido", async () => {
    const session = await login("20232020172", "clave-temporal-segura");

    const credRes = await handleAccessMock({
      request: accessRequest("/users/me/access-credential", "POST", {}, session),
      route: { path: "/users/me/access-credential", method: "POST", params: {} },
      requestId: "test-req-5",
    });
    const credData = await credRes.json();

    const receptionSession = await login("1000000001", "temporal-admin-2026");

    const res = await handleAccessMock({
      request: accessRequest(
        "/access-events/scan",
        "POST",
        {},
        receptionSession,
        {
          qrToken: credData.qrToken,
          direction: "ENTRY",
          checkpointId: "THIRD_FLOOR_RECEPTION",
        },
      ),
      route: { path: "/access-events/scan", method: "POST", params: {} },
      requestId: "test-req-6",
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.subjectType).toBe("MEMBER");
    expect(data.direction).toBe("ENTRY");
    expect(data.entryAt).toBeDefined();
    expect(data.exitAt).toBeNull();
  });
});

describe("handleAccessMock - Occupancy Current", () => {
  it("permite a recepción consultar ocupación actual", async () => {
    const receptionSession = await login("1000000001", "temporal-admin-2026");

    const res = await handleAccessMock({
      request: accessRequest("/access-events/current", "GET", {}, receptionSession),
      route: { path: "/access-events/current", method: "GET", params: {} },
      requestId: "test-req-7",
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.totalMembers).toBeDefined();
    expect(data.totalGuests).toBeDefined();
    expect(Array.isArray(data.items)).toBe(true);
  });
});

describe("Export functions", () => {
  it("listInvitationRecords exporta todas las invitaciones", () => {
    const invitations = listInvitationRecords();
    expect(Array.isArray(invitations)).toBe(true);
    expect(invitations.length).toBeGreaterThan(0);
  });

  it("listAccessEventRecords exporta todos los eventos de acceso", () => {
    const events = listAccessEventRecords();
    expect(Array.isArray(events)).toBe(true);
  });

  it("resetAccessMockState limpia el estado", () => {
    resetAccessMockState();
    const invitations = listInvitationRecords();
    const events = listAccessEventRecords();
    expect(invitations.length).toBe(1);
    expect(events.length).toBe(0);
  });
});