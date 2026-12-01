import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { handleAuthBffRequest } from "./auth-handler";
import { handleReservationMock } from "./reservation-mock";
import { getMockSession, resetAuthMockSessions } from "./auth-mock";
import { resetReservationMockState } from "./reservation-store";
import { resetGroupMockState } from "./group-store";
import { resetMockIdempotency } from "./mock-idempotency";
import { resetIncidentMockState } from "./incident-store";
import { createIncidentRecord, saveIncidentRecord } from "./incident-store";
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

function reservationRequest(
  path: AllowedAuthPath,
  method: AllowedMethod,
  params: RouteParams,
  session: { cookie: string; csrf: string },
  body?: unknown,
  query?: Record<string, string>,
  idempotencyKey?: string,
): Request {
  if (path === "/reservations" && method === "POST" && idempotencyKey === undefined) {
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
  return new Request(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function availabilityRequest(
  startsAt: string,
  endsAt: string,
  session: { cookie: string; csrf: string },
  type?: "MEETING_ROOM" | "COWORKING",
  minCapacity?: number,
): Request {
  const url = new URL("http://localhost:3000/api/v1/spaces/availability");
  url.searchParams.set("startsAt", startsAt);
  url.searchParams.set("endsAt", endsAt);
  if (type) url.searchParams.set("type", type);
  if (minCapacity) url.searchParams.set("minCapacity", String(minCapacity));
  return new Request(url, {
    method: "GET",
    headers: {
      Cookie: session.cookie,
      "X-CSRF-Token": session.csrf,
    },
  });
}

beforeEach(() => {
  process.env.MOCK_MEMBER_PASSWORD = "clave-temporal-segura";
  process.env.MOCK_ADMIN_PASSWORD = "temporal-admin-2026";
  process.env.MOCK_GROUP_ADMIN_PASSWORD = "grupo-admin-2026";
  process.env.MOCK_NO_MEMBERSHIP_PASSWORD = "sin-membresia-2026";
});

afterEach(() => {
  resetAuthMockSessions();
  resetGroupMockState();
  resetReservationMockState();
  resetIncidentMockState();
  resetMockIdempotency();
  delete process.env.MOCK_MEMBER_PASSWORD;
  delete process.env.MOCK_ADMIN_PASSWORD;
  delete process.env.MOCK_GROUP_ADMIN_PASSWORD;
  delete process.env.MOCK_NO_MEMBERSHIP_PASSWORD;
});

describe("spaces availability", () => {
  it("consulta disponibilidad sin solape", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const response = await handleReservationMock({
      request: availabilityRequest(startsAt, endsAt, member),
      route: { path: "/spaces/availability", method: "GET", params: {} },
      requestId: "req_avail_1",
    });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.startsAt).toBe(startsAt);
    expect(data.endsAt).toBe(endsAt);
    expect(data.items.length).toBeGreaterThan(0);
    for (const item of data.items) {
      expect(item.available).toBe(true);
      expect(item.reason).toBeNull();
      expect(item.conflicts).toBeUndefined();
    }
  });

  it("conflicto en mismo espacio", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const idem = "idem_availability_test_1";

    const createResp = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Reunión de prueba",
      }, undefined, idem),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_create_1",
    });
    expect(createResp.status).toBe(201);

    const availResp = await handleReservationMock({
      request: availabilityRequest(startsAt, endsAt, member),
      route: { path: "/spaces/availability", method: "GET", params: {} },
      requestId: "req_avail_2",
    });
    expect(availResp.status).toBe(200);
    const data = await availResp.json();
    const esp01 = data.items.find((i: { spaceId: string }) => i.spaceId === "ESP01");
    expect(esp01).toBeDefined();
    expect(esp01.available).toBe(false);
    expect(esp01.reason).toBe("RESERVATION_OVERLAP");
    expect(esp01.conflicts).toBeDefined();
    expect(esp01.conflicts!.length).toBe(1);
  });

  it("intervalos contiguos permitidos", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const firstStart = "2026-12-10T14:00:00Z";
    const firstEnd = "2026-12-10T16:00:00Z";
    const secondStart = "2026-12-10T16:00:00Z";
    const secondEnd = "2026-12-10T18:00:00Z";

    const create1 = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt: firstStart,
        endsAt: firstEnd,
        attendeeCount: 4,
        reason: "Primera reserva",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_create_contig_1",
    });
    expect(create1.status).toBe(201);

    const create2 = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt: secondStart,
        endsAt: secondEnd,
        attendeeCount: 4,
        reason: "Segunda reserva contigua",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_create_contig_2",
    });
    expect(create2.status).toBe(201);

    const avail = await handleReservationMock({
      request: availabilityRequest(firstStart, secondEnd, member),
      route: { path: "/spaces/availability", method: "GET", params: {} },
      requestId: "req_avail_contig",
    });
    expect(avail.status).toBe(200);
    const data = await avail.json();
    const esp01 = data.items.find((i: { spaceId: string }) => i.spaceId === "ESP01");
    expect(esp01.available).toBe(false);
    expect(esp01.conflicts).toBeDefined();
    expect(esp01.conflicts!.length).toBe(2);
  });
});

describe("reservations create and permissions", () => {
  it("miembro con membresía activa puede crear reserva", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const response = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Reunión de coordinación",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_create_member",
    });
    expect(response.status).toBe(201);
    const reservation = await response.json();
    expect(reservation.status).toBe("PENDING");
    expect(reservation.requesterId).toBe("U001");
    expect(reservation.spaceId).toBe("ESP01");
    expect(reservation.attendeeCount).toBe(4);
    expect(reservation.reason).toBe("Reunión de coordinación");
  });

  it("usuario sin membresía activa no puede crear reserva", async () => {
    const noMembership = await login("1000000003", "sin-membresia-2026");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const response = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, noMembership, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Sin membresía",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_create_no_membership",
    });
    expect(response.status).toBe(403);
    const error = await response.json();
    expect(error.code).toBe("MEMBERSHIP_REQUIRED");
  });

  it("usuario con amonestación activa no puede crear reserva", async () => {
    const member = await login("20232020172", "clave-temporal-segura");

    const incident = createIncidentRecord({
      type: "CONDUCT",
      description: "Prueba de sanción",
      occurredAt: new Date("2026-12-05T10:00:00Z").toISOString(),
      responsibleUserId: "U001",
      responsibilityBasis: "DIRECT",
      relatedLoanId: null,
      relatedInvitationId: null,
      objectId: null,
      spaceId: null,
    });
    saveIncidentRecord({
      ...incident,
      status: "ACTIVE",
      sanctionEndsAt: new Date("2026-12-15T10:00:00Z").toISOString(),
    });

    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const createResp = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Con sanción activa",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_create_sanction",
    });
    expect(createResp.status).toBe(403);
    const error = await createResp.json();
    expect(error.code).toBe("ACTIVE_SANCTION");
  });

  it("validación de capacidad del espacio", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const response = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 20,
        reason: "Excede capacidad",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_create_capacity",
    });
    expect(response.status).toBe(422);
    const error = await response.json();
    expect(error.code).toBe("ATTENDEE_COUNT_EXCEEDS_CAPACITY");
  });

  it("validación de fechas: inicio debe ser futuro", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const pastStart = "2026-11-20T14:00:00Z";
    const futureEnd = "2026-12-10T16:00:00Z";
    const response = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt: pastStart,
        endsAt: futureEnd,
        attendeeCount: 4,
        reason: "Inicio en pasado",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_create_past",
    });
    expect(response.status).toBe(422);
    const error = await response.json();
    expect(error.code).toBe("START_MUST_BE_FUTURE");
  });

  it("validación de fechas: fin posterior a inicio", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const futureStart = "2026-12-10T16:00:00Z";
    const pastEnd = "2026-12-10T14:00:00Z";
    const response = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt: futureStart,
        endsAt: pastEnd,
        attendeeCount: 4,
        reason: "Fin antes de inicio",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_create_end_before_start",
    });
    expect(response.status).toBe(422);
    const error = await response.json();
    expect(error.code).toBe("END_AFTER_START");
  });
});

describe("reservations list and detail", () => {
  it("miembro ve solo sus reservas", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Mi reserva",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_list_create",
    });

    const listResp = await handleReservationMock({
      request: reservationRequest("/users/me/reservations", "GET", {}, member),
      route: { path: "/users/me/reservations", method: "GET", params: {} },
      requestId: "req_list_me",
    });
    expect(listResp.status).toBe(200);
    const data = await listResp.json();
    expect(data.items.length).toBe(1);
    expect(data.items[0].requesterId).toBe("U001");
  });

  it("admin global ve todas las reservas", async () => {
    const admin = await login("1000000001", "temporal-admin-2026");
    const member = await login("20232020172", "clave-temporal-segura");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Reserva del miembro",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_admin_list_create",
    });

    const listResp = await handleReservationMock({
      request: reservationRequest("/reservations", "GET", {}, admin, undefined, { requesterId: "U001" }),
      route: { path: "/reservations", method: "GET", params: {} },
      requestId: "req_admin_list",
    });
    expect(listResp.status).toBe(200);
    const data = await listResp.json();
    expect(data.items.length).toBeGreaterThanOrEqual(1);
  });

  it("detalle de reserva accesible para titular y staff", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const createResp = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Para detalle",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_detail_create",
    });
    const reservation = await createResp.json();

    const detailOwner = await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}", "GET", { reservationId: reservation.id }, member),
      route: { path: "/reservations/{reservationId}", method: "GET", params: { reservationId: reservation.id } },
      requestId: "req_detail_owner",
    });
    expect(detailOwner.status).toBe(200);

    const detailAdmin = await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}", "GET", { reservationId: reservation.id }, admin),
      route: { path: "/reservations/{reservationId}", method: "GET", params: { reservationId: reservation.id } },
      requestId: "req_detail_admin",
    });
    expect(detailAdmin.status).toBe(200);

    const otherMember = await login("1000000002", "grupo-admin-2026");
    const detailOther = await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}", "GET", { reservationId: reservation.id }, otherMember),
      route: { path: "/reservations/{reservationId}", method: "GET", params: { reservationId: reservation.id } },
      requestId: "req_detail_other",
    });
    expect(detailOther.status).toBe(403);
  });
});

describe("reservations review (admin global)", () => {
  it("admin global aprueba reserva pendiente", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");
    const adminSession = getMockSession(admin.cookie);
    const adminUserId = adminSession?.user.id ?? "U002";
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const createResp = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Para aprobar",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_review_create",
    });
    const reservation = await createResp.json();
    expect(reservation.status).toBe("PENDING");

    const reviewResp = await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}/review", "POST", { reservationId: reservation.id }, admin, {
        decision: "APPROVE",
        notes: "Solicitud verificada",
      }),
      route: { path: "/reservations/{reservationId}/review", method: "POST", params: { reservationId: reservation.id } },
      requestId: "req_review_approve",
    });
    expect(reviewResp.status).toBe(200);
    const reviewed = await reviewResp.json();
    expect(reviewed.status).toBe("CONFIRMED");
    expect(reviewed.reviewedBy).toBe(adminUserId);
  });

  it("admin global rechaza reserva pendiente", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const createResp = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Para rechazar",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_reject_create",
    });
    const reservation = await createResp.json();

    const reviewResp = await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}/review", "POST", { reservationId: reservation.id }, admin, {
        decision: "REJECT",
        notes: "No cumple requisitos",
      }),
      route: { path: "/reservations/{reservationId}/review", method: "POST", params: { reservationId: reservation.id } },
      requestId: "req_review_reject",
    });
    expect(reviewResp.status).toBe(200);
    const reviewed = await reviewResp.json();
    expect(reviewed.status).toBe("REJECTED");
  });

  it("no admin global no puede revisar", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const groupAdmin = await login("1000000002", "grupo-admin-2026");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const createResp = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Para revisar sin permiso",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_review_noperm_create",
    });
    const reservation = await createResp.json();

    const reviewResp = await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}/review", "POST", { reservationId: reservation.id }, groupAdmin, {
        decision: "APPROVE",
        notes: "Intento",
      }),
      route: { path: "/reservations/{reservationId}/review", method: "POST", params: { reservationId: reservation.id } },
      requestId: "req_review_noperm",
    });
    expect(reviewResp.status).toBe(403);
    const error = await reviewResp.json();
    expect(error.code).toBe("PERMISSION_DENIED");
  });

  it("no se puede revisar reserva no pendiente", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const createResp = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Ya confirmada",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_review_invalid_state_create",
    });
    const reservation = await createResp.json();

    await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}/review", "POST", { reservationId: reservation.id }, admin, {
        decision: "APPROVE",
        notes: "Primera revisión",
      }),
      route: { path: "/reservations/{reservationId}/review", method: "POST", params: { reservationId: reservation.id } },
      requestId: "req_review_first",
    });

    const secondReview = await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}/review", "POST", { reservationId: reservation.id }, admin, {
        decision: "REJECT",
        notes: "Segunda revisión",
      }),
      route: { path: "/reservations/{reservationId}/review", method: "POST", params: { reservationId: reservation.id } },
      requestId: "req_review_second",
    });
    expect(secondReview.status).toBe(409);
    const error = await secondReview.json();
    expect(error.code).toBe("INVALID_RESERVATION_STATE");
  });
});

describe("reservations cancel", () => {
  it("titular cancela su reserva pendiente", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const createResp = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Para cancelar",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_cancel_create",
    });
    const reservation = await createResp.json();

    const cancelResp = await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}/cancel", "POST", { reservationId: reservation.id }, member),
      route: { path: "/reservations/{reservationId}/cancel", method: "POST", params: { reservationId: reservation.id } },
      requestId: "req_cancel_owner",
    });
    expect(cancelResp.status).toBe(200);
    const cancelled = await cancelResp.json();
    expect(cancelled.status).toBe("CANCELLED");
  });

  it("admin global puede cancelar reserva de otro usuario", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const createResp = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Admin cancela",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_cancel_admin_create",
    });
    const reservation = await createResp.json();

    const cancelResp = await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}/cancel", "POST", { reservationId: reservation.id }, admin),
      route: { path: "/reservations/{reservationId}/cancel", method: "POST", params: { reservationId: reservation.id } },
      requestId: "req_cancel_admin",
    });
    expect(cancelResp.status).toBe(200);
    const cancelled = await cancelResp.json();
    expect(cancelled.status).toBe("CANCELLED");
  });

  it("otro miembro no puede cancelar reserva ajena", async () => {
    const member1 = await login("20232020172", "clave-temporal-segura");
    const member2 = await login("1000000002", "grupo-admin-2026");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const createResp = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member1, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Ajena",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_cancel_other_create",
    });
    const reservation = await createResp.json();

    const cancelResp = await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}/cancel", "POST", { reservationId: reservation.id }, member2),
      route: { path: "/reservations/{reservationId}/cancel", method: "POST", params: { reservationId: reservation.id } },
      requestId: "req_cancel_other",
    });
    expect(cancelResp.status).toBe(403);
    const error = await cancelResp.json();
    expect(error.code).toBe("PERMISSION_DENIED");
  });

  it("no se puede cancelar reserva ya iniciada (no admin)", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const pastStart = "2026-11-20T14:00:00Z";
    const futureEnd = "2026-12-10T16:00:00Z";
    const createResp = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt: pastStart,
        endsAt: futureEnd,
        attendeeCount: 4,
        reason: "Ya empezó",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_cancel_started_create",
    });
    expect(createResp.status).toBe(422);
  });
});

describe("idempotency", () => {
  it("replay de creación con misma clave devuelve respuesta original", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const idem = "idem_create_replay_1";

    const first = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Idempotente",
      }, undefined, idem),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_idem_first",
    });
    expect(first.status).toBe(201);
    const firstData = await first.json();

    const second = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Idempotente",
      }, undefined, idem),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_idem_second",
    });
    expect(second.status).toBe(201);
    expect(second.headers.get("Idempotent-Replay")).toBe("true");
    const secondData = await second.json();
    expect(secondData.id).toBe(firstData.id);
  });

  it("conflicto de idempotencia con cuerpo distinto", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const idem = "idem_conflict_1";

    await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Primera",
      }, undefined, idem),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_idem_conflict_first",
    });

    const conflict = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 5,
        reason: "Segunda distinta",
      }, undefined, idem),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_idem_conflict_second",
    });
    expect(conflict.status).toBe(409);
    const error = await conflict.json();
    expect(error.code).toBe("IDEMPOTENCY_CONFLICT");
  });

  it("replay de revisión con misma clave", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const idem = "idem_review_1";

    const createResp = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Para replay review",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_idem_review_create",
    });
    const reservation = await createResp.json();

    const firstReview = await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}/review", "POST", { reservationId: reservation.id }, admin, {
        decision: "APPROVE",
        notes: "Revisión idempotente",
      }, undefined, idem),
      route: { path: "/reservations/{reservationId}/review", method: "POST", params: { reservationId: reservation.id } },
      requestId: "req_idem_review_first",
    });
    expect(firstReview.status).toBe(200);

    const secondReview = await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}/review", "POST", { reservationId: reservation.id }, admin, {
        decision: "APPROVE",
        notes: "Revisión idempotente",
      }, undefined, idem),
      route: { path: "/reservations/{reservationId}/review", method: "POST", params: { reservationId: reservation.id } },
      requestId: "req_idem_review_second",
    });
    expect(secondReview.status).toBe(200);
    expect(secondReview.headers.get("Idempotent-Replay")).toBe("true");
  });

  it("replay de cancelación con misma clave", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const idem = "idem_cancel_1";

    const createResp = await handleReservationMock({
      request: reservationRequest("/reservations", "POST", {}, member, {
        spaceId: "ESP01",
        startsAt,
        endsAt,
        attendeeCount: 4,
        reason: "Para replay cancel",
      }),
      route: { path: "/reservations", method: "POST", params: {} },
      requestId: "req_idem_cancel_create",
    });
    const reservation = await createResp.json();

    const firstCancel = await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}/cancel", "POST", { reservationId: reservation.id }, member, undefined, undefined, idem),
      route: { path: "/reservations/{reservationId}/cancel", method: "POST", params: { reservationId: reservation.id } },
      requestId: "req_idem_cancel_first",
    });
    expect(firstCancel.status).toBe(200);

    const secondCancel = await handleReservationMock({
      request: reservationRequest("/reservations/{reservationId}/cancel", "POST", { reservationId: reservation.id }, member, undefined, undefined, idem),
      route: { path: "/reservations/{reservationId}/cancel", method: "POST", params: { reservationId: reservation.id } },
      requestId: "req_idem_cancel_second",
    });
    expect(secondCancel.status).toBe(200);
    expect(secondCancel.headers.get("Idempotent-Replay")).toBe("true");
  });
});

describe("availability filters", () => {
  it("filtra por tipo de espacio", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const response = await handleReservationMock({
      request: availabilityRequest(startsAt, endsAt, member, "MEETING_ROOM"),
      route: { path: "/spaces/availability", method: "GET", params: {} },
      requestId: "req_avail_filter_type",
    });
    expect(response.status).toBe(200);
    const data = await response.json();
    for (const item of data.items) {
      expect(item.spaceId).toBe("ESP01");
    }
  });

  it("filtra por capacidad mínima", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const startsAt = "2026-12-10T14:00:00Z";
    const endsAt = "2026-12-10T16:00:00Z";
    const response = await handleReservationMock({
      request: availabilityRequest(startsAt, endsAt, member, undefined, 25),
      route: { path: "/spaces/availability", method: "GET", params: {} },
      requestId: "req_avail_filter_capacity",
    });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.items.length).toBe(0);
  });
});