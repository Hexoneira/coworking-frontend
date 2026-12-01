import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { handleAccessMock } from "./access-mock";
import { resetAccessMockState, listInvitationRecords, listAccessEventRecords } from "./access-store";
import { resetGroupMockState } from "./group-store";
import { createTestRequest as accessRequest, loginMockUser as login, resetMockTestAuth } from "./test-utils";

beforeEach(() => {
  process.env.MOCK_MEMBER_PASSWORD = "clave-temporal-segura";
  process.env.MOCK_ADMIN_PASSWORD = "temporal-admin-2026";
  process.env.MOCK_GROUP_ADMIN_PASSWORD = "grupo-admin-2026";
});

afterEach(() => {
  resetMockTestAuth();
  resetAccessMockState();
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