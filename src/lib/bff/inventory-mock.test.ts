import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { handleAuthBffRequest } from "./auth-handler";
import { handleInventoryMock } from "./inventory-mock";
import { resetAuthMockSessions } from "./auth-mock";
import { resetInventoryMockState } from "./inventory-store";
import { resetSpatialMockState } from "./spatial-store";
import { resetIncidentMockState } from "./incident-store";
import { resetMockIdempotency } from "./mock-idempotency";
import { resetGroupMockState } from "./group-store";
import type { AllowedAuthPath, AllowedMethod, RouteParams } from "./allowlist";
import type { components } from "@/lib/api/schema";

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
          currentPassword: effectivePassword,
          newPassword: "nueva-clave-segura-2026",
        }),
      }),
      ["auth", "change-password"],
      { env: MOCK_ENV },
    );
    loginPasswords.set(documentNumber, "nueva-clave-segura-2026");
  }
  return { cookie, csrf: payload.csrfToken };
}

function inventoryRequest(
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
    "Content-Type": "application/json",
  };
  if (method !== "GET") headers["X-CSRF-Token"] = session.csrf;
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
});

afterEach(() => {
  loginPasswords.clear();
  resetAuthMockSessions();
  resetInventoryMockState();
  resetGroupMockState();
  resetSpatialMockState();
  resetIncidentMockState();
  resetMockIdempotency();
  delete process.env.MOCK_MEMBER_PASSWORD;
  delete process.env.MOCK_ADMIN_PASSWORD;
  delete process.env.MOCK_GROUP_ADMIN_PASSWORD;
});

describe("categories", () => {
  it("lista categorías accesible para cualquier autenticado", async () => {
    const session = await login("20232020172", "clave-temporal-segura");
    const response = await handleInventoryMock({
      request: inventoryRequest("/categories", "GET", {}, session),
      route: { path: "/categories", method: "GET", params: {} },
      requestId: "req_categories",
    });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.items.length).toBeGreaterThanOrEqual(5);
    expect(data.items[0]).toHaveProperty("id");
    expect(data.items[0]).toHaveProperty("name");
    expect(data.items[0]).toHaveProperty("description");
  });

  it("crea categoría solo admin global", async () => {
    const admin = await login("1000000001", "temporal-admin-2026");
    const created = await handleInventoryMock({
      request: inventoryRequest(
        "/categories",
        "POST",
        {},
        admin,
        { name: "Nueva Categoría", description: "Descripción de prueba" },
        {},
        "idem_cat_001",
      ),
      route: { path: "/categories", method: "POST", params: {} },
      requestId: "req_create_cat",
    });
    expect(created.status).toBe(201);
    const cat = await created.json();
    expect(cat.name).toBe("Nueva Categoría");
    expect(cat.id).toMatch(/^C\d{2}$/);

    const member = await login("20232020172", "clave-temporal-segura");
    const forbidden = await handleInventoryMock({
      request: inventoryRequest(
        "/categories",
        "POST",
        {},
        member,
        { name: "Otra", description: "Desc" },
        {},
        "idem_cat_002",
      ),
      route: { path: "/categories", method: "POST", params: {} },
      requestId: "req_create_cat_forbidden",
    });
    expect(forbidden.status).toBe(403);
  });

  it("edita categoría solo admin global", async () => {
    const admin = await login("1000000001", "temporal-admin-2026");
    const updated = await handleInventoryMock({
      request: inventoryRequest(
        "/categories/{categoryId}",
        "PATCH",
        { categoryId: "C01" },
        admin,
        { name: "Computadores Actualizado" },
      ),
      route: { path: "/categories/{categoryId}", method: "PATCH", params: { categoryId: "C01" } },
      requestId: "req_update_cat",
    });
    expect(updated.status).toBe(200);
    expect((await updated.json()).name).toBe("Computadores Actualizado");
  });

  it("replay idempotente en creación de categoría", async () => {
    const admin = await login("1000000001", "temporal-admin-2026");
    const key = "idem_cat_replay_001";
    const first = await handleInventoryMock({
      request: inventoryRequest("/categories", "POST", {}, admin, { name: "Replay Cat", description: "Desc" }, {}, key),
      route: { path: "/categories", method: "POST", params: {} },
      requestId: "req_first",
    });
    expect(first.status).toBe(201);
    const firstBody = await first.json();
    const replay = await handleInventoryMock({
      request: inventoryRequest("/categories", "POST", {}, admin, { name: "Replay Cat", description: "Desc" }, {}, key),
      route: { path: "/categories", method: "POST", params: {} },
      requestId: "req_replay",
    });
    expect(replay.status).toBe(201);
    expect(replay.headers.get("Idempotent-Replay")).toBe("true");
    const replayBody = await replay.json();
    expect(replayBody.id).toBe(firstBody.id);
  });

  it("conflicto idempotencia con cuerpo distinto", async () => {
    const admin = await login("1000000001", "temporal-admin-2026");
    const key = "idem_cat_conflict_001";
    await handleInventoryMock({
      request: inventoryRequest("/categories", "POST", {}, admin, { name: "Cat A", description: "Desc A" }, {}, key),
      route: { path: "/categories", method: "POST", params: {} },
      requestId: "req_first_conflict",
    });
    const conflict = await handleInventoryMock({
      request: inventoryRequest("/categories", "POST", {}, admin, { name: "Cat B", description: "Desc B" }, {}, key),
      route: { path: "/categories", method: "POST", params: {} },
      requestId: "req_conflict",
    });
    expect(conflict.status).toBe(409);
    expect((await conflict.json()).code).toBe("IDEMPOTENCY_CONFLICT");
  });
});

describe("objects", () => {
  it("lista objetos con filtros", async () => {
    const session = await login("20232020172", "clave-temporal-segura");
    const response = await handleInventoryMock({
      request: inventoryRequest("/objects", "GET", {}, session, undefined, { ownerGroupId: "G-GLUD", status: "AVAILABLE" }),
      route: { path: "/objects", method: "GET", params: {} },
      requestId: "req_objects_filter",
    });
    expect(response.status).toBe(200);
    const data = await response.json() as { items: components["schemas"]["Object"][] };
    expect(data.items.every((o) => o.ownerGroupId === "G-GLUD")).toBe(true);
    expect(data.items.every((o) => o.status === "AVAILABLE")).toBe(true);
  });

  it("crea objeto en su grupo como admin de grupo", async () => {
    const groupAdmin = await login("1000000002", "grupo-admin-2026");
    const created = await handleInventoryMock({
      request: inventoryRequest(
        "/groups/{groupId}/objects",
        "POST",
        { groupId: "G-AZUL" },
        groupAdmin,
        {
          categoryId: "C01",
          name: "Nuevo Portátil",
          serialNumber: "NP-2026-001",
          allowsExternalLoan: true,
          estimatedValue: "5000000.00",
        },
        {},
        "idem_obj_001",
      ),
      route: { path: "/groups/{groupId}/objects", method: "POST", params: { groupId: "G-AZUL" } },
      requestId: "req_create_obj",
    });
    expect(created.status).toBe(201);
    const obj = await created.json();
    expect(obj.ownerGroupId).toBe("G-AZUL");
    expect(obj.status).toBe("AVAILABLE");
    expect(obj.serialNumber).toBe("NP-2026-001");
  });

  it("niega crear objeto en grupo ajeno", async () => {
    const groupAdmin = await login("1000000002", "grupo-admin-2026");
    const forbidden = await handleInventoryMock({
      request: inventoryRequest(
        "/groups/{groupId}/objects",
        "POST",
        { groupId: "G-GLUD" },
        groupAdmin,
        {
          categoryId: "C01",
          name: "Intruso",
          serialNumber: "IN-2026-001",
          allowsExternalLoan: true,
          estimatedValue: "1000000.00",
        },
        {},
        "idem_obj_002",
      ),
      route: { path: "/groups/{groupId}/objects", method: "POST", params: { groupId: "G-GLUD" } },
      requestId: "req_create_obj_forbidden",
    });
    expect(forbidden.status).toBe(403);
  });

  it("detalle de objeto accesible para miembros del grupo propietario", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const response = await handleInventoryMock({
      request: inventoryRequest("/objects/{objectId}", "GET", { objectId: "E001" }, member),
      route: { path: "/objects/{objectId}", method: "GET", params: { objectId: "E001" } },
      requestId: "req_obj_detail",
    });
    expect(response.status).toBe(200);
    const obj = await response.json();
    expect(obj.id).toBe("E001");
    expect(obj.ownerGroupId).toBe("G-GLUD");
  });

  it("edita objeto solo admin del grupo propietario", async () => {
    const groupAdmin = await login("1000000002", "grupo-admin-2026");
    const updated = await handleInventoryMock({
      request: inventoryRequest("/objects/{objectId}", "PATCH", { objectId: "E006" }, groupAdmin, { name: "MacBook Pro 14 M3 Actualizado" }),
      route: { path: "/objects/{objectId}", method: "PATCH", params: { objectId: "E006" } },
      requestId: "req_update_obj",
    });
    expect(updated.status).toBe(200);
    expect((await updated.json()).name).toBe("MacBook Pro 14 M3 Actualizado");
  });

  it("cambia estado de objeto con observaciones", async () => {
    const groupAdmin = await login("1000000002", "grupo-admin-2026");
    const updated = await handleInventoryMock({
      request: inventoryRequest("/objects/{objectId}/status", "POST", { objectId: "E007" }, groupAdmin, {
        targetStatus: "MAINTENANCE",
        observations: "Falla en teclado",
      }),
      route: { path: "/objects/{objectId}/status", method: "POST", params: { objectId: "E007" } },
      requestId: "req_change_status",
    });
    expect(updated.status).toBe(200);
    const obj = await updated.json();
    expect(obj.status).toBe("MAINTENANCE");
  });

  it("historial de objeto accesible para miembros del grupo propietario", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const response = await handleInventoryMock({
      request: inventoryRequest("/objects/{objectId}/history", "GET", { objectId: "E004" }, member),
      route: { path: "/objects/{objectId}/history", method: "GET", params: { objectId: "E004" } },
      requestId: "req_obj_history",
    });
    expect(response.status).toBe(200);
    const history = await response.json();
    expect(Array.isArray(history)).toBe(true);
    expect(history.length).toBeGreaterThan(0);
    expect(history[0]).toHaveProperty("status");
    expect(history[0]).toHaveProperty("changedAt");
    expect(history[0]).toHaveProperty("observations");
  });

  it("no permite cambiar estado de objeto en préstamo a mantenimiento", async () => {
    const groupAdmin = await login("1000000002", "grupo-admin-2026");
    const forbidden = await handleInventoryMock({
      request: inventoryRequest("/objects/{objectId}/status", "POST", { objectId: "E006" }, groupAdmin, {
        targetStatus: "MAINTENANCE",
        observations: "Intento inválido",
      }),
      route: { path: "/objects/{objectId}/status", method: "POST", params: { objectId: "E006" } },
      requestId: "req_change_status_on_loan",
    });
    expect(forbidden.status).toBe(409);
  });

  it("replay idempotente en creación de objeto", async () => {
    const groupAdmin = await login("1000000002", "grupo-admin-2026");
    const key = "idem_obj_replay_001";
    const first = await handleInventoryMock({
      request: inventoryRequest(
        "/groups/{groupId}/objects",
        "POST",
        { groupId: "G-AZUL" },
        groupAdmin,
        { categoryId: "C01", name: "Replay Obj", serialNumber: "RO-001", allowsExternalLoan: true, estimatedValue: "1000000.00" },
        {},
        key,
      ),
      route: { path: "/groups/{groupId}/objects", method: "POST", params: { groupId: "G-AZUL" } },
      requestId: "req_obj_first",
    });
    expect(first.status).toBe(201);
    const firstBody = await first.json();
    const replay = await handleInventoryMock({
      request: inventoryRequest(
        "/groups/{groupId}/objects",
        "POST",
        { groupId: "G-AZUL" },
        groupAdmin,
        { categoryId: "C01", name: "Replay Obj", serialNumber: "RO-001", allowsExternalLoan: true, estimatedValue: "1000000.00" },
        {},
        key,
      ),
      route: { path: "/groups/{groupId}/objects", method: "POST", params: { groupId: "G-AZUL" } },
      requestId: "req_obj_replay",
    });
    expect(replay.status).toBe(201);
    expect(replay.headers.get("Idempotent-Replay")).toBe("true");
    expect((await replay.json()).id).toBe(firstBody.id);
  });
});

describe("loans", () => {
  it("lista préstamos del miembro autenticado", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const response = await handleInventoryMock({
      request: inventoryRequest("/loans", "GET", {}, member, undefined, { borrowerId: "me" }),
      route: { path: "/loans", method: "GET", params: {} },
      requestId: "req_my_loans",
    });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.items.every((l: components["schemas"]["Loan"]) => l.borrowerId === "U001")).toBe(true);
  });

  it("lista préstamos de objetos de su grupo como admin de grupo", async () => {
    const groupAdmin = await login("1000000002", "grupo-admin-2026");
    const response = await handleInventoryMock({
      request: inventoryRequest("/loans", "GET", {}, groupAdmin, undefined, { ownerGroupId: "G-AZUL" }),
      route: { path: "/loans", method: "GET", params: {} },
      requestId: "req_group_loans",
    });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.items.every((l: components["schemas"]["Loan"]) => l.ownerGroupId === "G-AZUL")).toBe(true);
  });

  it("crea préstamo interno cuando el grupo coincide", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const created = await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, member, { objectId: "E001", dueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString() }, {}, "idem_loan_001"),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_create_internal_loan",
    });
    expect(created.status).toBe(201);
    const loan = await created.json();
    expect(loan.loanKind).toBe("INTERNAL");
    expect(loan.borrowerId).toBe("U001");
    expect(loan.ownerGroupId).toBe("G-GLUD");
    expect(loan.status).toBe("ACTIVE");
  });

  it("crea préstamo externo cuando el grupo difiere y el objeto lo permite", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const created = await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, member, { objectId: "E007", dueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString() }, {}, "idem_loan_002"),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_create_external_loan",
    });
    expect(created.status).toBe(201);
    const loan = await created.json();
    expect(loan.loanKind).toBe("EXTERNAL");
    expect(loan.borrowerGroupId).toBe("G-GLUD");
    expect(loan.ownerGroupId).toBe("G-AZUL");
  });

  it("niega préstamo externo si el objeto no lo permite", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const forbidden = await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, member, { objectId: "E008", dueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString() }, {}, "idem_loan_003"),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_external_not_allowed",
    });
    expect(forbidden.status).toBe(409);
    expect((await forbidden.json()).code).toBe("EXTERNAL_LOAN_NOT_ALLOWED");
  });

  it("aplica límite de 3 préstamos activos", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const dueAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();

    await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, member, { objectId: "E001", dueAt }, {}, "idem_loan_l1"),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_loan_1",
    });
    await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, member, { objectId: "E002", dueAt }, {}, "idem_loan_l2"),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_loan_2",
    });
    await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, member, { objectId: "E003", dueAt }, {}, "idem_loan_l3"),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_loan_3",
    });

    const fourth = await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, member, { objectId: "E007", dueAt }, {}, "idem_loan_l4"),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_loan_4",
    });
    expect(fourth.status).toBe(409);
    expect((await fourth.json()).code).toBe("LOAN_LIMIT_EXCEEDED");
  });

  it("detalle de préstamo accesible para titular y admin propietario", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const created = await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, member, { objectId: "E002", dueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString() }, {}, "idem_loan_detail"),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_create_for_detail",
    });
    const loan = await created.json();

    const detail = await handleInventoryMock({
      request: inventoryRequest("/loans/{loanId}", "GET", { loanId: loan.id }, member),
      route: { path: "/loans/{loanId}", method: "GET", params: { loanId: loan.id } },
      requestId: "req_loan_detail",
    });
    expect(detail.status).toBe(200);
    expect((await detail.json()).id).toBe(loan.id);
  });

  it("devuelve préstamo con outcome RETURNED", async () => {
    const groupAdmin = await login("1000000002", "grupo-admin-2026");
    const created = await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, groupAdmin, { objectId: "E007", dueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString() }, {}, "idem_loan_return"),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_create_for_return",
    });
    const loan = await created.json();

    const returned = await handleInventoryMock({
      request: inventoryRequest("/loans/{loanId}/return", "POST", { loanId: loan.id }, groupAdmin, { outcome: "RETURNED", observations: "Devuelto en buen estado" }, {}, "idem_return_001"),
      route: { path: "/loans/{loanId}/return", method: "POST", params: { loanId: loan.id } },
      requestId: "req_return_loan",
    });
    expect(returned.status).toBe(200);
    const result = await returned.json();
    expect(result.loan.status).toBe("RETURNED");
    expect(result.loan.returnedAt).not.toBeNull();
    expect(result.incidentCreated).toBe(false);
    expect(result.object.status).toBe("AVAILABLE");
  });

  it("devuelve préstamo con outcome DAMAGED crea incidente", async () => {
    const groupAdmin = await login("1000000001", "temporal-admin-2026");
    const created = await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, groupAdmin, { objectId: "E001", dueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString() }, {}, "idem_loan_damaged"),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_create_for_damaged",
    });
    const loan = await created.json();

    const returned = await handleInventoryMock({
      request: inventoryRequest("/loans/{loanId}/return", "POST", { loanId: loan.id }, groupAdmin, { outcome: "DAMAGED", observations: "Pantalla rota" }, {}, "idem_return_damaged"),
      route: { path: "/loans/{loanId}/return", method: "POST", params: { loanId: loan.id } },
      requestId: "req_return_damaged",
    });
    expect(returned.status).toBe(200);
    const result = await returned.json();
    expect(result.loan.status).toBe("DAMAGED");
    expect(result.incidentCreated).toBe(true);
    expect(result.object.status).toBe("MAINTENANCE");
  });

  it("devuelve préstamo con outcome LOST crea incidente", async () => {
    const groupAdmin = await login("1000000001", "temporal-admin-2026");
    const created = await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, groupAdmin, { objectId: "E002", dueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString() }, {}, "idem_loan_lost"),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_create_for_lost",
    });
    const loan = await created.json();

    const returned = await handleInventoryMock({
      request: inventoryRequest("/loans/{loanId}/return", "POST", { loanId: loan.id }, groupAdmin, { outcome: "LOST", observations: "No se encuentra el equipo" }, {}, "idem_return_lost"),
      route: { path: "/loans/{loanId}/return", method: "POST", params: { loanId: loan.id } },
      requestId: "req_return_lost",
    });
    expect(returned.status).toBe(200);
    const result = await returned.json();
    expect(result.loan.status).toBe("LOST");
    expect(result.incidentCreated).toBe(true);
    expect(result.object.status).toBe("RETIRED");
  });

  it("anula préstamo solo admin global antes de entrega", async () => {
    const admin = await login("1000000001", "temporal-admin-2026");
    const created = await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, admin, { objectId: "E001", dueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString() }, {}, "idem_loan_cancel"),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_create_for_cancel",
    });
    const loan = await created.json();

    const cancelled = await handleInventoryMock({
      request: inventoryRequest("/loans/{loanId}/cancel", "POST", { loanId: loan.id }, admin, {}, {}, "idem_cancel_001"),
      route: { path: "/loans/{loanId}/cancel", method: "POST", params: { loanId: loan.id } },
      requestId: "req_cancel_loan",
    });
    expect(cancelled.status).toBe(200);
    const result = await cancelled.json();
    expect(result.status).toBe("CANCELLED");
    expect(result.returnedAt).not.toBeNull();
  });

  it("niega anular préstamo a admin de grupo", async () => {
    const groupAdmin = await login("1000000002", "grupo-admin-2026");
    const created = await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, groupAdmin, { objectId: "E006", dueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString() }, {}, "idem_loan_cancel_forbidden"),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_create_for_cancel_forbidden",
    });
    const loan = await created.json();

    const forbidden = await handleInventoryMock({
      request: inventoryRequest("/loans/{loanId}/cancel", "POST", { loanId: loan.id }, groupAdmin, {}, {}, "idem_cancel_forbidden"),
      route: { path: "/loans/{loanId}/cancel", method: "POST", params: { loanId: loan.id } },
      requestId: "req_cancel_forbidden",
    });
    expect(forbidden.status).toBe(403);
  });

  it("replay idempotente en creación de préstamo", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const key = "idem_loan_replay_001";
    const dueAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
    const first = await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, member, { objectId: "E001", dueAt }, {}, key),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_loan_first",
    });
    expect(first.status).toBe(201);
    const firstBody = await first.json();
    const replay = await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, member, { objectId: "E001", dueAt }, {}, key),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_loan_replay",
    });
    expect(replay.status).toBe(201);
    expect(replay.headers.get("Idempotent-Replay")).toBe("true");
    expect((await replay.json()).id).toBe(firstBody.id);
  });

  it("replay idempotente en devolución", async () => {
    const admin = await login("1000000001", "temporal-admin-2026");
    const key = "idem_return_replay_001";
    const created = await handleInventoryMock({
      request: inventoryRequest("/loans", "POST", {}, admin, { objectId: "E003", dueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString() }, {}, "idem_loan_for_return_replay"),
      route: { path: "/loans", method: "POST", params: {} },
      requestId: "req_loan_for_replay",
    });
    const loan = await created.json();

    const firstReturn = await handleInventoryMock({
      request: inventoryRequest("/loans/{loanId}/return", "POST", { loanId: loan.id }, admin, { outcome: "RETURNED", observations: "Ok" }, {}, key),
      route: { path: "/loans/{loanId}/return", method: "POST", params: { loanId: loan.id } },
      requestId: "req_first_return",
    });
    expect(firstReturn.status).toBe(200);
    const firstBody = await firstReturn.json();

    const replayReturn = await handleInventoryMock({
      request: inventoryRequest("/loans/{loanId}/return", "POST", { loanId: loan.id }, admin, { outcome: "RETURNED", observations: "Ok" }, {}, key),
      route: { path: "/loans/{loanId}/return", method: "POST", params: { loanId: loan.id } },
      requestId: "req_replay_return",
    });
    expect(replayReturn.status).toBe(200);
    expect(replayReturn.headers.get("Idempotent-Replay")).toBe("true");
    expect((await replayReturn.json()).loan.id).toBe(firstBody.loan.id);
  });

  it("atajo /users/me/loans funciona", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const response = await handleInventoryMock({
      request: inventoryRequest("/users/me/loans", "GET", {}, member),
      route: { path: "/users/me/loans", method: "GET", params: {} },
      requestId: "req_me_loans",
    });
    expect(response.status).toBe(200);
    const data = await response.json() as { items: components["schemas"]["Loan"][] };
    expect(data.items.every((l: components["schemas"]["Loan"]) => l.borrowerId === "U001")).toBe(true);
  });
});

describe("spaces", () => {
  it("filtra espacios por capacidad para cualquier autenticado", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const response = await handleInventoryMock({
      request: inventoryRequest("/spaces", "GET", {}, member, undefined, { minCapacity: "10" }),
      route: { path: "/spaces", method: "GET", params: {} },
      requestId: "req_spaces_filter",
    });
    expect(response.status).toBe(200);
    const data = await response.json() as { items: components["schemas"]["Space"][] };
    expect(data.items.map((space) => space.id)).toEqual(["ESP02"]);
  });

  it("crea un espacio con replay idempotente", async () => {
    const admin = await login("1000000001", "temporal-admin-2026");
    const payload = {
      name: "Sala Norte",
      typeId: "TE01",
      capacity: 6,
      usageMode: "RESERVABLE",
      locationId: "D002",
    };
    const first = await handleInventoryMock({
      request: inventoryRequest("/spaces", "POST", {}, admin, payload, {}, "idem_space_001"),
      route: { path: "/spaces", method: "POST", params: {} },
      requestId: "req_space_create",
    });
    const replay = await handleInventoryMock({
      request: inventoryRequest("/spaces", "POST", {}, admin, payload, {}, "idem_space_001"),
      route: { path: "/spaces", method: "POST", params: {} },
      requestId: "req_space_replay",
    });
    expect(first.status).toBe(201);
    const created = await first.json() as components["schemas"]["Space"];
    expect(created.type).toBe("MEETING_ROOM");
    expect(replay.status).toBe(201);
    expect(replay.headers.get("Idempotent-Replay")).toBe("true");
    expect((await replay.json()).id).toBe(created.id);
  });

  it("impide crear espacios a un miembro", async () => {
    const member = await login("20232020172", "clave-temporal-segura");
    const response = await handleInventoryMock({
      request: inventoryRequest("/spaces", "POST", {}, member, {
        name: "Sala Prohibida",
        typeId: "TE01",
        capacity: 4,
        usageMode: "RESERVABLE",
        locationId: "D001",
      }, {}, "idem_space_forbidden"),
      route: { path: "/spaces", method: "POST", params: {} },
      requestId: "req_space_forbidden",
    });
    expect(response.status).toBe(403);
  });

  it("edita el estado operativo de un espacio", async () => {
    const admin = await login("1000000001", "temporal-admin-2026");
    const response = await handleInventoryMock({
      request: inventoryRequest("/spaces/{spaceId}", "PATCH", { spaceId: "ESP01" }, admin, { operationalStatus: "MAINTENANCE" }),
      route: { path: "/spaces/{spaceId}", method: "PATCH", params: { spaceId: "ESP01" } },
      requestId: "req_space_patch",
    });
    expect(response.status).toBe(200);
    expect((await response.json()).operationalStatus).toBe("MAINTENANCE");
  });
});