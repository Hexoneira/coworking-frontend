import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "@/lib/api/client";
import {
  changePassword,
  getSession,
  login,
  logout,
  logoutAll,
} from "./services";

function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  const status = init.status ?? 200;
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
}

function sessionPayload(requiresPasswordChange = false) {
  return {
    user: {
      id: "U001",
      documentNumber: "20232020172",
      firstName: "Valentina",
      lastName: "Rojas",
      email: "vrojas@udistrital.edu.co",
      globalRole: "MEMBER",
      primaryGroupId: "G-GLUD",
      active: true,
      createdAt: "2026-11-27T14:30:00Z",
    },
    memberships: [],
    requiresPasswordChange,
    csrfToken: "csrf_service_test",
  };
}

describe("auth services", () => {
  it("publica credenciales en /auth/login y conserva la sesión devuelta", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse(sessionPayload(true)),
    );
    const client = createApiClient({ fetchImpl: fetchMock });

    const session = await login(
      { documentNumber: "20232020172", password: "clave-temporal-segura" },
      client,
    );

    expect(session.requiresPasswordChange).toBe(true);
    expect(client.getCsrfToken()).toBe("csrf_service_test");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/auth/login");
    expect(JSON.parse(init?.body as string)).toEqual({
      documentNumber: "20232020172",
      password: "clave-temporal-segura",
    });
  });

  it("consulta /auth/session", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse(sessionPayload()),
    );
    const client = createApiClient({ fetchImpl: fetchMock });

    const session = await getSession(client);

    expect(session.user.id).toBe("U001");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/auth/session");
  });

  it("envía solo currentPassword y newPassword al cambiar clave", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse(undefined, { status: 204 }),
    );
    const client = createApiClient({ fetchImpl: fetchMock });
    client.setCsrfToken("csrf_service_test");

    await changePassword(
      { currentPassword: "clave-anterior-2026", newPassword: "clave-nueva-2026" },
      client,
    );

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/auth/change-password");
    expect(JSON.parse(init?.body as string)).toEqual({
      currentPassword: "clave-anterior-2026",
      newPassword: "clave-nueva-2026",
    });
    expect(new Headers(init?.headers).get("X-CSRF-Token")).toBe(
      "csrf_service_test",
    );
  });

  it("limpia el estado local al cerrar sesión incluso si falla el request", async () => {
    const successFetch = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse(undefined, { status: 204 }),
    );
    const successClient = createApiClient({ fetchImpl: successFetch });
    successClient.setCsrfToken("csrf_service_test");

    await logout(successClient);
    expect(successClient.getCsrfToken()).toBeNull();

    const failureClient = createApiClient({
      fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline")),
    });
    failureClient.setCsrfToken("csrf_service_test");

    await expect(logout(failureClient)).rejects.toThrow(TypeError);
    expect(failureClient.getCsrfToken()).toBeNull();
  });

  it("confirma la contraseña en logout-all y limpia el estado", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse(undefined, { status: 204 }),
    );
    const client = createApiClient({ fetchImpl: fetchMock });
    client.setCsrfToken("csrf_service_test");

    await logoutAll("clave-nueva-2026", client);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/auth/logout-all");
    expect(JSON.parse(init?.body as string)).toEqual({
      password: "clave-nueva-2026",
    });
    expect(client.getCsrfToken()).toBeNull();
  });
});
