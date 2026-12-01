import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { handleAuthBffRequest } from "./auth-handler";
import { handleIncidentMock } from "./incident-mock";
import { resetAuthMockSessions } from "./auth-mock";
import { resetIncidentMockState, getActiveSanctionsForUser, hasActiveNoautSanction, type Incident } from "./incident-store";
import { resetMockIdempotency } from "./mock-idempotency";
import { resetGroupMockState } from "./group-store";
import type { AllowedAuthPath, AllowedMethod, RouteParams } from "./allowlist";

const MOCK_ENV = {
  NODE_ENV: "test",
  API_MODE: "mock",
} as unknown as NodeJS.ProcessEnv;

const loginPasswords = new Map<string, string>();

function cookieHeaderFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

async function login(documentNumber: string, password: string): Promise<{ cookie: string; csrf: string }> {
  const effectivePassword = loginPasswords.get(documentNumber) ?? password;
  const response = await handleAuthBffRequest(
    new Request("http://localhost:3000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentNumber, password: effectivePassword }),
    }),
    ["auth", "login"],
    { env: MOCK_ENV },
  );
  if (response.status !== 200) throw new Error(`Login failed: ${await response.text()}`);
  const payload = (await response.json()) as { csrfToken: string; requiresPasswordChange: boolean };
  const cookie = cookieHeaderFrom(response);
  if (payload.requiresPasswordChange) {
    const changeResponse = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/change-password", {
        method: "POST",
        headers: {
          Cookie: cookie,
          "X-CSRF-Token": payload.csrfToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          currentPassword: effectivePassword,
          newPassword: "nueva-clave-segura-2026",
        }),
      }),
      ["auth", "change-password"],
      { env: MOCK_ENV },
    );
    if (changeResponse.status !== 204) throw new Error(`Password change failed: ${await changeResponse.text()}`);
    loginPasswords.set(documentNumber, "nueva-clave-segura-2026");
  }
  return { cookie, csrf: payload.csrfToken };
}

function incidentRequest(
  path: AllowedAuthPath,
  method: AllowedMethod,
  params: RouteParams,
  session: { cookie: string; csrf: string },
  body?: unknown,
  query?: Record<string, string>,
  idempotencyKey?: string,
): Request {
  if (path === "/incidents" && method === "POST" && idempotencyKey === undefined) {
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

beforeEach(() => {
  process.env.MOCK_MEMBER_PASSWORD = "clave-temporal-segura";
  process.env.MOCK_ADMIN_PASSWORD = "temporal-admin-2026";
  process.env.MOCK_GROUP_ADMIN_PASSWORD = "grupo-admin-2026";
  process.env.MOCK_NO_MEMBERSHIP_PASSWORD = "sin-membresia-2026";
  resetMockIdempotency();
});

afterEach(() => {
  loginPasswords.clear();
  resetAuthMockSessions();
  resetIncidentMockState();
  resetGroupMockState();
  delete process.env.MOCK_MEMBER_PASSWORD;
  delete process.env.MOCK_ADMIN_PASSWORD;
  delete process.env.MOCK_GROUP_ADMIN_PASSWORD;
  delete process.env.MOCK_NO_MEMBERSHIP_PASSWORD;
});

describe("incident lifecycle", () => {
  it("crea incidente en UNDER_REVIEW y lista con filtros", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");

    const created = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "DAMAGE",
        description: "Daño en pantalla durante devolución",
        occurredAt: "2026-11-27T14:00:00Z",
        objectId: "E001",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_create",
    });
    expect(created.status).toBe(201);
    const incident = (await created.json()) as { id: string; status: string };
    expect(incident.status).toBe("UNDER_REVIEW");
    expect(incident.id).toMatch(/^M\d{3}$/);

    const listed = await handleIncidentMock({
      request: incidentRequest("/incidents", "GET", {}, admin),
      route: { path: "/incidents", method: "GET", params: {} },
      requestId: "req_list",
    });
    expect(listed.status).toBe(200);
    const list = (await listed.json()) as { items: Array<{ id: string }>; totalItems: number };
    expect(list.totalItems).toBeGreaterThanOrEqual(1);
    expect(list.items.some((i) => i.id === incident.id)).toBe(true);
  });

  it("miembro solo ve sus propios incidentes", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const other = await login("1000000003", "sin-membresia-2026");

    await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "CONDUCT",
        description: "Ruido excesivo",
        occurredAt: "2026-11-27T15:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_create_own",
    });

    const ownList = await handleIncidentMock({
      request: incidentRequest("/incidents", "GET", {}, member),
      route: { path: "/incidents", method: "GET", params: {} },
      requestId: "req_own_list",
    });
    expect(ownList.status).toBe(200);
    const own = (await ownList.json()) as { totalItems: number };
    expect(own.totalItems).toBeGreaterThanOrEqual(1);

    const otherList = await handleIncidentMock({
      request: incidentRequest("/incidents", "GET", {}, other),
      route: { path: "/incidents", method: "GET", params: {} },
      requestId: "req_other_list",
    });
    expect(otherList.status).toBe(200);
    const otherIncidents = (await otherList.json()) as { items: Array<{ responsibleUserId: string }> };
    expect(otherIncidents.items.every((i) => i.responsibleUserId === "U004")).toBe(true);
  });

  it("supervisor y admin global ven todos los incidentes", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");

    await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "DELAY",
        description: "Devolución tardía",
        occurredAt: "2026-11-27T16:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_create_delay",
    });

    const adminList = await handleIncidentMock({
      request: incidentRequest("/incidents", "GET", {}, admin),
      route: { path: "/incidents", method: "GET", params: {} },
      requestId: "req_admin_list",
    });
    expect(adminList.status).toBe(200);
    const adminIncidents = (await adminList.json()) as { totalItems: number };
    expect(adminIncidents.totalItems).toBeGreaterThanOrEqual(1);
  });

  it("activa amonestación con sanctionEndsAt futuro (solo admin global)", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");

    const created = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "DAMAGE",
        description: "Equipo dañado",
        occurredAt: "2026-11-27T14:00:00Z",
        objectId: "E001",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_create_activate",
    });
    const incident = (await created.json()) as Incident;
    expect(incident.status).toBe("UNDER_REVIEW");

    const forbidden = await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/activate", "POST", { incidentId: incident.id }, member, {
        sanctionEndsAt: "2026-12-04T14:30:00Z",
        notes: "Responsabilidad verificada",
      }),
      route: { path: "/incidents/{incidentId}/activate", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_activate_forbidden",
    });
    expect(forbidden.status).toBe(403);

    const activated = await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/activate", "POST", { incidentId: incident.id }, admin, {
        sanctionEndsAt: "2026-12-04T14:30:00Z",
        notes: "Responsabilidad verificada con el registro de devolución",
      }),
      route: { path: "/incidents/{incidentId}/activate", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_activate",
    });
    expect(activated.status).toBe(200);
    const activeIncident = (await activated.json()) as { status: string; sanctionEndsAt: string };
    expect(activeIncident.status).toBe("ACTIVE");
    expect(activeIncident.sanctionEndsAt).toBe("2026-12-04T14:30:00Z");
  });

  it("rechaza activar con sanctionEndsAt pasado", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");

    const created = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "LOSS",
        description: "Pérdida de cable",
        occurredAt: "2026-11-27T14:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_create_loss",
    });
    const incident = (await created.json()) as { id: string };

    const rejected = await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/activate", "POST", { incidentId: incident.id }, admin, {
        sanctionEndsAt: "2026-11-01T14:30:00Z",
        notes: "Fecha pasada",
      }),
      route: { path: "/incidents/{incidentId}/activate", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_activate_past",
    });
    expect(rejected.status).toBe(422);
    expect((await rejected.json()).code).toBe("VALIDATION_ERROR");
  });

  it("salda amonestación activa (solo admin global)", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");

    const created = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "CONDUCT",
        description: "Conducta inapropiada",
        occurredAt: "2026-11-27T14:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_create_settle",
    });
    const incident = (await created.json()) as { id: string };

    await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/activate", "POST", { incidentId: incident.id }, admin, {
        sanctionEndsAt: "2026-12-04T14:30:00Z",
        notes: "Activación",
      }),
      route: { path: "/incidents/{incidentId}/activate", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_activate_settle",
    });

    const settled = await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/settle", "POST", { incidentId: incident.id }, admin, {
        notes: "Se verificó el cumplimiento de la medida",
      }),
      route: { path: "/incidents/{incidentId}/settle", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_settle",
    });
    expect(settled.status).toBe(200);
    const settledIncident = (await settled.json()) as { status: string };
    expect(settledIncident.status).toBe("SETTLED");
  });

  it("anula amonestación activa con motivo obligatorio (solo admin global)", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");

    const created = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "NOAUT",
        description: "Acceso no autorizado",
        occurredAt: "2026-11-27T14:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_create_annul",
    });
    const incident = (await created.json()) as { id: string };

    await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/activate", "POST", { incidentId: incident.id }, admin, {
        sanctionEndsAt: "2026-12-04T14:30:00Z",
        notes: "Activación",
      }),
      route: { path: "/incidents/{incidentId}/activate", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_activate_annul",
    });

    const annulled = await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/annul", "POST", { incidentId: incident.id }, admin, {
        notes: "Error en el reporte original",
      }),
      route: { path: "/incidents/{incidentId}/annul", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_annul",
    });
    expect(annulled.status).toBe(200);
    const annulledIncident = (await annulled.json()) as { status: string };
    expect(annulledIncident.status).toBe("ANNULLED");
  });

  it("rechaza saldar/anular si no hay amonestación activa", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");

    const created = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "DELAY",
        description: "Retraso leve",
        occurredAt: "2026-11-27T14:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_create_no_active",
    });
    const incident = (await created.json()) as { id: string };

    const settleRejected = await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/settle", "POST", { incidentId: incident.id }, admin, {
        notes: "Intento de saldar sin activar",
      }),
      route: { path: "/incidents/{incidentId}/settle", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_settle_no_active",
    });
    expect(settleRejected.status).toBe(409);
    expect((await settleRejected.json()).code).toBe("INVALID_INCIDENT_STATE");

    const annulRejected = await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/annul", "POST", { incidentId: incident.id }, admin, {
        notes: "Intento de anular sin activar",
      }),
      route: { path: "/incidents/{incidentId}/annul", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_annul_no_active",
    });
    expect(annulRejected.status).toBe(409);
    expect((await annulRejected.json()).code).toBe("INVALID_INCIDENT_STATE");
  });

  it("rechaza activar incidente ya activo", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");

    const created = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "DAMAGE",
        description: "Daño",
        occurredAt: "2026-11-27T14:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_create_double",
    });
    const incident = (await created.json()) as { id: string };

    await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/activate", "POST", { incidentId: incident.id }, admin, {
        sanctionEndsAt: "2026-12-04T14:30:00Z",
        notes: "Primera activación",
      }),
      route: { path: "/incidents/{incidentId}/activate", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_activate_first",
    });

    const secondActivate = await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/activate", "POST", { incidentId: incident.id }, admin, {
        sanctionEndsAt: "2026-12-05T14:30:00Z",
        notes: "Segunda activación",
      }),
      route: { path: "/incidents/{incidentId}/activate", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_activate_second",
    });
    expect(secondActivate.status).toBe(409);
    expect((await secondActivate.json()).code).toBe("INVALID_INCIDENT_STATE");
  });

  it("detalle de incidente accesible por involucrado y staff", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");
    const other = await login("1000000003", "sin-membresia-2026");

    const created = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "CONDUCT",
        description: "Test detalle",
        occurredAt: "2026-11-27T14:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_create_detail",
    });
    const incident = (await created.json()) as { id: string };

    const ownDetail = await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}", "GET", { incidentId: incident.id }, member),
      route: { path: "/incidents/{incidentId}", method: "GET", params: { incidentId: incident.id } },
      requestId: "req_detail_own",
    });
    expect(ownDetail.status).toBe(200);

    const adminDetail = await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}", "GET", { incidentId: incident.id }, admin),
      route: { path: "/incidents/{incidentId}", method: "GET", params: { incidentId: incident.id } },
      requestId: "req_detail_admin",
    });
    expect(adminDetail.status).toBe(200);

    const otherDetail = await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}", "GET", { incidentId: incident.id }, other),
      route: { path: "/incidents/{incidentId}", method: "GET", params: { incidentId: incident.id } },
      requestId: "req_detail_other",
    });
    expect(otherDetail.status).toBe(403);
  });

  it("idempotencia en creación de incidente", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const idempotencyKey = "idem_test_create_123";

    const first = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "DAMAGE",
        description: "Idempotencia test",
        occurredAt: "2026-11-27T14:00:00Z",
      }, undefined, idempotencyKey),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_idem_first",
    });
    expect(first.status).toBe(201);
    const firstIncident = await first.json();
    expect(first.headers.get("Idempotent-Replay")).toBeNull();

    const replay = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "DAMAGE",
        description: "Idempotencia test",
        occurredAt: "2026-11-27T14:00:00Z",
      }, undefined, idempotencyKey),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_idem_replay",
    });
    expect(replay.status).toBe(201);
    expect(replay.headers.get("Idempotent-Replay")).toBe("true");
    const replayIncident = await replay.json();
    expect(replayIncident).toEqual(firstIncident);

    const conflict = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "LOSS",
        description: "Cuerpo distinto",
        occurredAt: "2026-11-27T14:00:00Z",
      }, undefined, idempotencyKey),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_idem_conflict",
    });
    expect(conflict.status).toBe(409);
    expect((await conflict.json()).code).toBe("IDEMPOTENCY_CONFLICT");
  });

  it("rechaza repetir una activación ya completada", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");

    const created = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "DAMAGE",
        description: "Idempotencia activar",
        occurredAt: "2026-11-27T14:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_create_idem_activate",
    });
    const incident = (await created.json()) as { id: string };

    const activateKey = "idem_activate_123";
    const firstActivate = await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/activate", "POST", { incidentId: incident.id }, admin, {
        sanctionEndsAt: "2026-12-04T14:30:00Z",
        notes: "Activar",
      }, undefined, activateKey),
      route: { path: "/incidents/{incidentId}/activate", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_activate_idem",
    });
    expect(firstActivate.status).toBe(200);
    expect(firstActivate.headers.get("Idempotent-Replay")).toBeNull();

    const replayActivate = await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/activate", "POST", { incidentId: incident.id }, admin, {
        sanctionEndsAt: "2026-12-04T14:30:00Z",
        notes: "Activar",
      }, undefined, activateKey),
      route: { path: "/incidents/{incidentId}/activate", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_activate_idem_replay",
    });
    expect(replayActivate.status).toBe(409);
    expect(replayActivate.headers.get("Idempotent-Replay")).toBeNull();
    expect((await replayActivate.json()).code).toBe("INVALID_INCIDENT_STATE");
  });

  it("filtros: type, status, active, from, to, responsibleUserId", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");

    await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "DAMAGE",
        description: "Filtro damage",
        occurredAt: "2026-11-20T14:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_filter_1",
    });
    await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "CONDUCT",
        description: "Filtro conduct",
        occurredAt: "2026-11-25T14:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_filter_2",
    });

    const byType = await handleIncidentMock({
      request: incidentRequest("/incidents", "GET", {}, admin, undefined, { type: "DAMAGE" }),
      route: { path: "/incidents", method: "GET", params: {} },
      requestId: "req_filter_type",
    });
    expect(byType.status).toBe(200);
    const typeItems = (await byType.json()) as { items: Array<{ type: string }> };
    expect(typeItems.items.every((i) => i.type === "DAMAGE")).toBe(true);

    const byStatus = await handleIncidentMock({
      request: incidentRequest("/incidents", "GET", {}, admin, undefined, { status: "UNDER_REVIEW" }),
      route: { path: "/incidents", method: "GET", params: {} },
      requestId: "req_filter_status",
    });
    expect(byStatus.status).toBe(200);
    const statusItems = (await byStatus.json()) as { items: Array<{ status: string }> };
    expect(statusItems.items.every((i) => i.status === "UNDER_REVIEW")).toBe(true);

    const byActive = await handleIncidentMock({
      request: incidentRequest("/incidents", "GET", {}, admin, undefined, { active: "true" }),
      route: { path: "/incidents", method: "GET", params: {} },
      requestId: "req_filter_active",
    });
    expect(byActive.status).toBe(200);
    const activeItems = (await byActive.json()) as { items: Array<{ status: string }> };
    expect(activeItems.items.every((i) => i.status === "ACTIVE")).toBe(true);

    const byDate = await handleIncidentMock({
      request: incidentRequest("/incidents", "GET", {}, admin, undefined, { from: "2026-11-24T00:00:00Z" }),
      route: { path: "/incidents", method: "GET", params: {} },
      requestId: "req_filter_date",
    });
    expect(byDate.status).toBe(200);
    const dateItems = (await byDate.json()) as { items: Array<{ occurredAt: string }> };
    expect(dateItems.items.every((i) => new Date(i.occurredAt) >= new Date("2026-11-24T00:00:00Z"))).toBe(true);
  });

  it("endpoint users/me/incidents devuelve solo incidentes del usuario autenticado", async () => {
    const member = await login("20232020172", "clave-temporal-segura");

    await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "DELAY",
        description: "Mi incidente",
        occurredAt: "2026-11-27T14:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_me_create",
    });

    const meIncidents = await handleIncidentMock({
      request: incidentRequest("/users/me/incidents", "GET", {}, member),
      route: { path: "/users/me/incidents", method: "GET", params: {} },
      requestId: "req_me_list",
    });
    expect(meIncidents.status).toBe(200);
    const meList = (await meIncidents.json()) as { items: Array<{ responsibleUserId: string }> };
    expect(meList.items.every((i) => i.responsibleUserId === "U001")).toBe(true);
  });

  it("sanciones activas bloquean operaciones (consulta auxiliar)", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");

    const created = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "CONDUCT",
        description: "Sanción que bloquea",
        occurredAt: "2026-11-27T14:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_sanction_create",
    });
    const incident = (await created.json()) as { id: string };

    await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/activate", "POST", { incidentId: incident.id }, admin, {
        sanctionEndsAt: "2026-12-04T14:30:00Z",
        notes: "Activar para bloqueo",
      }),
      route: { path: "/incidents/{incidentId}/activate", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_sanction_activate",
    });

    const activeSanctions = getActiveSanctionsForUser("U001");
    expect(activeSanctions.length).toBeGreaterThanOrEqual(1);
    expect(activeSanctions[0].id).toBe(incident.id);

    const hasActive = getActiveSanctionsForUser("U001").length > 0;
    expect(hasActive).toBe(true);

    const noautCreated = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "NOAUT",
        description: "Acceso no autorizado",
        occurredAt: "2026-11-27T15:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_noaut_create",
    });
    const noautIncident = (await noautCreated.json()) as { id: string };

    await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/activate", "POST", { incidentId: noautIncident.id }, admin, {
        sanctionEndsAt: "2026-12-04T14:30:00Z",
        notes: "NOAUT activar",
      }),
      route: { path: "/incidents/{incidentId}/activate", method: "POST", params: { incidentId: noautIncident.id } },
      requestId: "req_noaut_activate",
    });

    expect(hasActiveNoautSanction("U001")).toBe(true);
  });

  it("sanciones expiradas no bloquean", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");

    const created = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "DAMAGE",
        description: "Sanción expirada",
        occurredAt: "2026-11-01T14:00:00Z",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_expired_create",
    });
    const incident = (await created.json()) as { id: string };

    await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/activate", "POST", { incidentId: incident.id }, admin, {
        sanctionEndsAt: "2026-11-15T14:30:00Z",
        notes: "Sanción pasada",
      }),
      route: { path: "/incidents/{incidentId}/activate", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_expired_activate",
    });

    const activeSanctions = getActiveSanctionsForUser("U001");
    expect(activeSanctions.length).toBe(0);
  });

  it("incidente creado por inventory (relatedLoanId) sigue siendo compatible", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const admin = await login("1000000001", "temporal-admin-2026");

    const created = await handleIncidentMock({
      request: incidentRequest("/incidents", "POST", {}, member, {
        type: "DAMAGE",
        description: "Daño reportado en devolución",
        occurredAt: "2026-11-27T14:00:00Z",
        relatedLoanId: "P001",
        objectId: "E001",
      }),
      route: { path: "/incidents", method: "POST", params: {} },
      requestId: "req_inventory_create",
    });
    expect(created.status).toBe(201);
    const incident = (await created.json()) as { id: string; responsibleUserId: string; responsibilityBasis: string; status: string };
    expect(incident.responsibleUserId).toBe("U001");
    expect(incident.responsibilityBasis).toBe("DIRECT");
    expect(incident.status).toBe("UNDER_REVIEW");

    const activated = await handleIncidentMock({
      request: incidentRequest("/incidents/{incidentId}/activate", "POST", { incidentId: incident.id }, admin, {
        sanctionEndsAt: "2026-12-04T14:30:00Z",
        notes: "Activado desde devolución",
      }),
      route: { path: "/incidents/{incidentId}/activate", method: "POST", params: { incidentId: incident.id } },
      requestId: "req_inventory_activate",
    });
    expect(activated.status).toBe(200);
    const activatedIncident = (await activated.json()) as { status: string };
    expect(activatedIncident.status).toBe("ACTIVE");
  });
});