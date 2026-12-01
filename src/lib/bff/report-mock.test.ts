import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { handleAuthBffRequest } from "./auth-handler";
import { handleReportMock } from "./report-mock";
import { resetAuthMockSessions } from "./auth-mock";
import { createInvitation, manualAccess, resetAccessMockState } from "./access-store";
import { resetReservationMockState } from "./reservation-store";
import { listLoanRecords, listObjectRecords, resetInventoryMockState } from "./inventory-store";
import { resetSpatialMockState } from "./spatial-store";
import { resetGroupMockState } from "./group-store";
import { resetMockIdempotency } from "./mock-idempotency";
import type { AllowedAuthPath, RouteParams } from "./allowlist";

const MOCK_ENV = {
  NODE_ENV: "test",
  API_MODE: "mock",
} as unknown as NodeJS.ProcessEnv;

async function login(documentNumber: string, password: string) {
  const response = await handleAuthBffRequest(
    new Request("http://localhost:3000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentNumber, password }),
    }),
    ["auth", "login"],
    { env: MOCK_ENV },
  );
  const payload = await response.json() as { csrfToken: string; requiresPasswordChange: boolean };
  const cookie = response.headers.getSetCookie().map((item) => item.split(";")[0]).join("; ");
  if (payload.requiresPasswordChange) {
    await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/change-password", {
        method: "POST",
        headers: { Cookie: cookie, "X-CSRF-Token": payload.csrfToken, "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: password, newPassword: "nueva-clave-segura-2026" }),
      }),
      ["auth", "change-password"],
      { env: MOCK_ENV },
    );
  }
  return { cookie, csrf: payload.csrfToken };
}

function reportRequest(
  path: AllowedAuthPath,
  params: RouteParams,
  session: { cookie: string; csrf: string },
  query: Record<string, string> = {},
): Request {
  const url = new URL(`http://localhost:3000/api/v1${path}`);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  return new Request(url, { headers: { Cookie: session.cookie } });
}

beforeEach(() => {
  process.env.MOCK_MEMBER_PASSWORD = "clave-temporal-segura";
  process.env.MOCK_ADMIN_PASSWORD = "temporal-admin-2026";
  process.env.MOCK_GROUP_ADMIN_PASSWORD = "grupo-admin-2026";
});

afterEach(() => {
  resetAuthMockSessions();
  resetAccessMockState();
  resetReservationMockState();
  resetInventoryMockState();
  resetSpatialMockState();
  resetGroupMockState();
  resetMockIdempotency();
  delete process.env.MOCK_MEMBER_PASSWORD;
  delete process.env.MOCK_ADMIN_PASSWORD;
  delete process.env.MOCK_GROUP_ADMIN_PASSWORD;
});

describe("reports", () => {
  it("calcula invitados y presencia desde eventos reales", async () => {
    const created = createInvitation({
      hostId: "U001",
      guest: {
        documentNumber: "999001",
        firstName: "Invitado",
        lastName: "Reporte",
        email: "invitado@example.com",
        phone: "3000000000",
      },
      spaceId: "ESP01",
      purpose: "Validación de reportes",
      validForMinutes: 60,
    });
    const event = manualAccess({
      subjectType: "GUEST",
      invitationId: created.invitation.id,
      direction: "ENTRY",
      checkpointId: "THIRD_FLOOR_RECEPTION",
      reason: "Prueba de presencia",
    });
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");
    const interval = {
      from: new Date(Date.now() - 60_000).toISOString(),
      to: new Date(Date.now() + 60_000).toISOString(),
    };

    const guestResponse = handleReportMock({
      request: reportRequest("/reports/guest-entries", {}, member, { ...interval, hostId: "U001" }),
      route: { path: "/reports/guest-entries", method: "GET", params: {} },
      requestId: "req_report_guests",
    });
    const presenceResponse = handleReportMock({
      request: reportRequest("/reports/presence", {}, admin, interval),
      route: { path: "/reports/presence", method: "GET", params: {} },
      requestId: "req_report_presence",
    });

    expect(guestResponse.status).toBe(200);
    expect(await guestResponse.json()).toMatchObject({ hostId: "U001", uniqueGuests: 1, totalEntries: 1 });
    expect(presenceResponse.status).toBe(200);
    const presence = await presenceResponse.json();
    expect(presence.items.some((item: { subjectId: string }) => item.subjectId === event.subjectId)).toBe(true);
  });

  it("calcula préstamos externos y protege el alcance del grupo", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const response = handleReportMock({
      request: reportRequest("/groups/{groupId}/reports/external-loans", { groupId: "G-GLUD" }, member),
      route: { path: "/groups/{groupId}/reports/external-loans", method: "GET", params: { groupId: "G-GLUD" } },
      requestId: "req_report_external",
    });
    const forbidden = handleReportMock({
      request: reportRequest("/groups/{groupId}/reports/external-loans", { groupId: "G-AZUL" }, member),
      route: { path: "/groups/{groupId}/reports/external-loans", method: "GET", params: { groupId: "G-AZUL" } },
      requestId: "req_report_external_forbidden",
    });

    const expectedExternal = new Set(
      listLoanRecords({ ownerGroupId: "G-GLUD", openOnly: true })
        .filter((loan) => loan.borrowerGroupId !== "G-GLUD")
        .map((loan) => loan.objectId),
    ).size;
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      groupId: "G-GLUD",
      totalInventory: listObjectRecords({ ownerGroupId: "G-GLUD" }).length,
      externalLoanedObjects: expectedExternal,
    });
    expect(forbidden.status).toBe(403);
  });

  it("devuelve conflictos vacíos cuando no hay reservas y valida el intervalo", async () => {
    const admin = await login("1000000001", "temporal-admin-2026");
    const response = handleReportMock({
      request: reportRequest("/reports/reservation-conflicts", {}, admin, {
        spaceId: "ESP01",
        from: "2026-12-01T00:00:00Z",
        to: "2026-12-02T00:00:00Z",
      }),
      route: { path: "/reports/reservation-conflicts", method: "GET", params: {} },
      requestId: "req_report_conflicts",
    });
    const invalid = handleReportMock({
      request: reportRequest("/reports/reservation-conflicts", {}, admin, {
        spaceId: "ESP01",
        from: "2026-12-03T00:00:00Z",
        to: "2026-12-02T00:00:00Z",
      }),
      route: { path: "/reports/reservation-conflicts", method: "GET", params: {} },
      requestId: "req_report_invalid_interval",
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ spaceId: "ESP01", items: [] });
    expect(invalid.status).toBe(400);
  });
});
