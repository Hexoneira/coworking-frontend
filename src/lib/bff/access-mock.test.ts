import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { handleAccessMock } from "./access-mock";
import { resetAccessMockState, listInvitationRecords, listAccessEventRecords } from "./access-store";
import { createIncidentRecord, resetIncidentMockState, saveIncidentRecord } from "./incident-store";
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
  resetIncidentMockState();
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

  it("bloquea invitaciones cuando el anfitrión tiene una sanción activa", async () => {
    const session = await login("20232020172", "clave-temporal-segura");
    const incident = createIncidentRecord({
      type: "CONDUCT",
      description: "Sanción de prueba",
      occurredAt: new Date().toISOString(),
      responsibleUserId: "U001",
      responsibilityBasis: "DIRECT",
      relatedLoanId: null,
      relatedInvitationId: null,
      objectId: null,
      spaceId: null,
    });
    saveIncidentRecord({ ...incident, status: "ACTIVE", sanctionEndsAt: null });

    const response = await handleAccessMock({
      request: accessRequest(
        "/invitations",
        "POST",
        {},
        session,
        {
          guest: {
            documentNumber: "7777777777",
            firstName: "Persona",
            lastName: "Invitada",
            email: "invitada@example.com",
            phone: "3002222222",
          },
          spaceId: "ESP01",
          purpose: "Visita de prueba",
          validForMinutes: 60,
        },
      ),
      route: { path: "/invitations", method: "POST", params: {} },
      requestId: "test-active-sanction-invitation",
    });

    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe("ACTIVE_SANCTION");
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

  it("permite emitir un nuevo QR para salir y actualiza la ocupación", async () => {
    const memberSession = await login("20232020172", "clave-temporal-segura");
    const receptionSession = await login("1000000001", "temporal-admin-2026");
    const firstCredentialResponse = await handleAccessMock({
      request: accessRequest("/users/me/access-credential", "POST", {}, memberSession),
      route: { path: "/users/me/access-credential", method: "POST", params: {} },
      requestId: "test-entry-credential",
    });
    const firstCredential = await firstCredentialResponse.json();
    const entryResponse = await handleAccessMock({
      request: accessRequest(
        "/access-events/scan",
        "POST",
        {},
        receptionSession,
        {
          qrToken: firstCredential.qrToken,
          direction: "ENTRY",
          checkpointId: "THIRD_FLOOR_RECEPTION",
        },
      ),
      route: { path: "/access-events/scan", method: "POST", params: {} },
      requestId: "test-member-entry",
    });
    expect(entryResponse.status).toBe(201);

    const exitCredentialResponse = await handleAccessMock({
      request: accessRequest("/users/me/access-credential", "POST", {}, memberSession),
      route: { path: "/users/me/access-credential", method: "POST", params: {} },
      requestId: "test-exit-credential",
    });
    expect(exitCredentialResponse.status).toBe(200);
    const exitCredential = await exitCredentialResponse.json();
    const exitResponse = await handleAccessMock({
      request: accessRequest(
        "/access-events/scan",
        "POST",
        {},
        receptionSession,
        {
          qrToken: exitCredential.qrToken,
          direction: "EXIT",
          checkpointId: "THIRD_FLOOR_RECEPTION",
        },
      ),
      route: { path: "/access-events/scan", method: "POST", params: {} },
      requestId: "test-member-exit",
    });

    expect(exitResponse.status).toBe(201);
    const occupancyResponse = await handleAccessMock({
      request: accessRequest("/access-events/current", "GET", {}, receptionSession),
      route: { path: "/access-events/current", method: "GET", params: {} },
      requestId: "test-occupancy-after-exit",
    });
    expect((await occupancyResponse.json()).totalMembers).toBe(0);
    expect(listAccessEventRecords().find((event) => event.direction === "ENTRY")?.exitAt).not.toBeNull();
  });

  it("actualiza la ocupación al registrar una salida manual", async () => {
    const memberSession = await login("20232020172", "clave-temporal-segura");
    const receptionSession = await login("1000000001", "temporal-admin-2026");
    const credentialResponse = await handleAccessMock({
      request: accessRequest("/users/me/access-credential", "POST", {}, memberSession),
      route: { path: "/users/me/access-credential", method: "POST", params: {} },
      requestId: "test-manual-exit-credential",
    });
    const credential = await credentialResponse.json();
    const entryResponse = await handleAccessMock({
      request: accessRequest(
        "/access-events/scan",
        "POST",
        {},
        receptionSession,
        {
          qrToken: credential.qrToken,
          direction: "ENTRY",
          checkpointId: "THIRD_FLOOR_RECEPTION",
        },
      ),
      route: { path: "/access-events/scan", method: "POST", params: {} },
      requestId: "test-manual-exit-entry",
    });
    expect(entryResponse.status).toBe(201);

    const exitResponse = await handleAccessMock({
      request: accessRequest(
        "/access-events/manual",
        "POST",
        {},
        receptionSession,
        {
          subjectType: "MEMBER",
          memberId: "U001",
          direction: "EXIT",
          checkpointId: "THIRD_FLOOR_RECEPTION",
          reason: "Validación de salida manual",
        },
      ),
      route: { path: "/access-events/manual", method: "POST", params: {} },
      requestId: "test-manual-exit",
    });
    expect(exitResponse.status).toBe(201);

    const occupancyResponse = await handleAccessMock({
      request: accessRequest("/access-events/current", "GET", {}, receptionSession),
      route: { path: "/access-events/current", method: "GET", params: {} },
      requestId: "test-manual-exit-occupancy",
    });
    expect((await occupancyResponse.json()).totalMembers).toBe(0);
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