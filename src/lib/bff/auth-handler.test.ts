import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleAuthBffRequest } from "./auth-handler";
import { resetAuthMockSessions } from "./auth-mock";

beforeEach(() => {
  process.env.MOCK_MEMBER_PASSWORD = "clave-temporal-segura";
  process.env.MOCK_ADMIN_PASSWORD = "temporal-admin-2026";
  process.env.MOCK_GROUP_ADMIN_PASSWORD = "grupo-admin-2026";
});

afterEach(() => {
  resetAuthMockSessions();
  delete process.env.MOCK_MEMBER_PASSWORD;
  delete process.env.MOCK_ADMIN_PASSWORD;
  delete process.env.MOCK_GROUP_ADMIN_PASSWORD;
});

const PROXY_ENV = {
  NODE_ENV: "production",
  API_MODE: "proxy",
  COWORKING_API_URL: "https://api.internal.coworking.local",
} as unknown as NodeJS.ProcessEnv;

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

describe("handleAuthBffRequest", () => {
  it("rechaza rutas fuera de la allowlist con 404 application/problem+json y rutas con path inválido con 400", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    const disallowed = [
      undefined,
      [],
      ["admin"],
      ["auth", "register"],
      ["unknown-domain"],
      ["guest-pass", "unknown"],
      ["auth", "login", "extra"],
    ];

    for (const segments of disallowed) {
      const response = await handleAuthBffRequest(
        new Request("http://localhost:3000/api/v1", { method: "GET" }),
        segments,
        { env: PROXY_ENV, fetchImpl: fetchMock },
      );

      expect(response.status).toBe(404);
      expect(response.headers.get("Content-Type")).toContain(
        "application/problem+json",
      );
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      const problem = (await response.json()) as { code: string; status: number };
      expect(problem.status).toBe(404);
      expect(problem.code).toBe("NOT_FOUND");
    }

    const traversal = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/../users", {
        method: "GET",
      }),
      ["auth", "..", "users"],
      { env: PROXY_ENV, fetchImpl: fetchMock },
    );
    expect(traversal.status).toBe(400);
    expect(traversal.headers.get("Content-Type")).toContain(
      "application/problem+json",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("valida métodos permitidos por cada ruta de autenticación", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    const disallowedCases: Array<{
      segments: string[];
      method: string;
      expectedAllow: string;
    }> = [
      { segments: ["auth", "login"], method: "GET", expectedAllow: "POST" },
      { segments: ["auth", "session"], method: "POST", expectedAllow: "GET" },
      { segments: ["auth", "logout"], method: "DELETE", expectedAllow: "POST" },
      {
        segments: ["auth", "logout-all"],
        method: "GET",
        expectedAllow: "POST",
      },
      {
        segments: ["auth", "change-password"],
        method: "PATCH",
        expectedAllow: "POST",
      },
    ];

    for (const testCase of disallowedCases) {
      const response = await handleAuthBffRequest(
        new Request("http://localhost:3000/api/v1/auth", {
          method: testCase.method,
        }),
        testCase.segments,
        { env: PROXY_ENV, fetchImpl: fetchMock },
      );

      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe(testCase.expectedAllow);
      expect(response.headers.get("Content-Type")).toContain(
        "application/problem+json",
      );
    }

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("propaga body, cookies, CSRF, Idempotency-Key y X-Request-Id con cache no-store y URL upstream fija", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "X-Request-Id": "req_upstream_01",
        },
      }),
    );

    const bodyPayload = JSON.stringify({
      documentNumber: "20232020172",
      password: "clave-temporal-segura",
    });

    const response = await handleAuthBffRequest(
      new Request(
        "http://localhost:3000/api/v1/auth/login?evil=https://attacker.test",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: "session=abc123",
            "X-CSRF-Token": "csrf_xyz",
            "Idempotency-Key": "idem-1234567890123456",
            "X-Request-Id": "req_client_01",
          },
          body: bodyPayload,
        },
      ),
      ["auth", "login"],
      { env: PROXY_ENV, fetchImpl: fetchMock },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Request-Id")).toBe("req_upstream_01");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [targetUrl, init] = fetchMock.mock.calls[0];
    expect(targetUrl).toBe("https://api.internal.coworking.local/api/v1/auth/login?evil=https%3A%2F%2Fattacker.test");
    expect(init?.cache).toBe("no-store");
    expect(init?.method).toBe("POST");

    const forwardedHeaders = new Headers(init?.headers);
    expect(forwardedHeaders.get("cookie")).toBe("session=abc123");
    expect(forwardedHeaders.get("x-csrf-token")).toBe("csrf_xyz");
    expect(forwardedHeaders.get("idempotency-key")).toBe(
      "idem-1234567890123456",
    );
    expect(forwardedHeaders.get("x-request-id")).toBe("req_client_01");
    expect(forwardedHeaders.get("content-type")).toBe("application/json");

    const forwardedBody = new TextDecoder().decode(
      init?.body as ArrayBuffer,
    );
    expect(forwardedBody).toBe(bodyPayload);
  });

  it("propaga query y cuerpo JSON en rutas PATCH dinámicas", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ active: false }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const bodyPayload = JSON.stringify({ active: false });

    const response = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/groups/G-GLUD?includeInactive=true&page=2", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: bodyPayload,
      }),
      ["groups", "G-GLUD"],
      { env: PROXY_ENV, fetchImpl: fetchMock },
    );

    expect(response.status).toBe(200);
    const [targetUrl, init] = fetchMock.mock.calls[0];
    expect(targetUrl).toBe(
      "https://api.internal.coworking.local/api/v1/groups/G-GLUD?includeInactive=true&page=2",
    );
    expect(init?.method).toBe("PATCH");
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
    expect(new TextDecoder().decode(init?.body as ArrayBuffer)).toBe(bodyPayload);
  });

  it("reenvía los health checks a la raíz del servicio upstream", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () =>
      new Response(JSON.stringify({ status: "ok" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    for (const healthPath of ["live", "ready"]) {
      const response = await handleAuthBffRequest(
        new Request(`http://localhost:3000/api/v1/health/${healthPath}`),
        ["health", healthPath],
        { env: PROXY_ENV, fetchImpl: fetchMock },
      );

      expect(response.status).toBe(200);
    }

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "https://api.internal.coworking.local/health/live",
      "https://api.internal.coworking.local/health/ready",
    ]);
  });

  it("filtra headers hop-by-hop y bloquea Authorization fuera de los pases de invitado", async () => {
    const upstreamHeaders = new Headers({
      "Content-Type": "application/json",
      Connection: "keep-alive, x-custom-hop",
      "Keep-Alive": "timeout=5",
      "Transfer-Encoding": "chunked",
      "X-Custom-Hop": "secret",
      "X-Request-Id": "req_safe_1",
    });

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ user: { id: "U001" } }), {
        status: 200,
        headers: upstreamHeaders,
      }),
    );

    const response = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/session", {
        method: "GET",
        headers: {
          Authorization: "Bearer secreto-que-no-debe-pasar",
          "Proxy-Authorization": "Basic abc",
          Connection: "keep-alive",
          "Keep-Alive": "timeout=5",
          "Transfer-Encoding": "chunked",
          TE: "trailers",
          Upgrade: "websocket",
          Cookie: "session=s1",
        },
      }),
      ["auth", "session"],
      { env: PROXY_ENV, fetchImpl: fetchMock },
    );

    const forwardedHeaders = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(forwardedHeaders.get("authorization")).toBeNull();
    expect(forwardedHeaders.get("proxy-authorization")).toBeNull();
    expect(forwardedHeaders.get("connection")).toBeNull();
    expect(forwardedHeaders.get("keep-alive")).toBeNull();
    expect(forwardedHeaders.get("transfer-encoding")).toBeNull();
    expect(forwardedHeaders.get("te")).toBeNull();
    expect(forwardedHeaders.get("upgrade")).toBeNull();
    expect(forwardedHeaders.get("cookie")).toBe("session=s1");

    expect(response.headers.get("connection")).toBeNull();
    expect(response.headers.get("keep-alive")).toBeNull();
    expect(response.headers.get("transfer-encoding")).toBeNull();
    expect(response.headers.get("x-custom-hop")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("reenvía únicamente el bearer token para consultar o generar una credencial de pase", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ qrToken: "opaque" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const response = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/guest-pass/access-credential", {
        method: "POST",
        headers: { Authorization: "Bearer guest-pass-token" },
      }),
      ["guest-pass", "access-credential"],
      { env: PROXY_ENV, fetchImpl: fetchMock },
    );

    expect(response.status).toBe(200);
    const forwardedHeaders = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(forwardedHeaders.get("authorization")).toBe("Bearer guest-pass-token");
  });

  it("propaga múltiples Set-Cookie intactos desde FastAPI", async () => {
    const upstreamHeaders = new Headers({
      "Content-Type": "application/json",
    });
    upstreamHeaders.append(
      "Set-Cookie",
      "session=opaque123; Path=/; HttpOnly; SameSite=Lax",
    );
    upstreamHeaders.append(
      "Set-Cookie",
      "csrf_token=csrf456; Path=/; SameSite=Lax",
    );

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ csrfToken: "csrf456" }), {
        status: 200,
        headers: upstreamHeaders,
      }),
    );

    const response = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentNumber: "20232020172",
          password: "clave-temporal-segura",
        }),
      }),
      ["auth", "login"],
      { env: PROXY_ENV, fetchImpl: fetchMock },
    );

    expect(response.headers.getSetCookie()).toEqual([
      "session=opaque123; Path=/; HttpOnly; SameSite=Lax",
      "csrf_token=csrf456; Path=/; SameSite=Lax",
    ]);
  });

  it("preserva status, Content-Type y cuerpo exacto de application/problem+json", async () => {
    const rawProblem = JSON.stringify({
      type: "https://coworking-ud.local/errors/password-change-required",
      title: "Cambio de contraseña obligatorio",
      status: 403,
      detail: "Debes actualizar tu contraseña temporal antes de continuar.",
      instance: "/api/v1/auth/session",
      code: "PASSWORD_CHANGE_REQUIRED",
      requestId: "req_backend_403",
      errors: [],
    });

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(rawProblem, {
        status: 403,
        headers: {
          "Content-Type": "application/problem+json; charset=utf-8",
          "X-Request-Id": "req_backend_403",
        },
      }),
    );

    const response = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/session", {
        method: "GET",
      }),
      ["auth", "session"],
      { env: PROXY_ENV, fetchImpl: fetchMock },
    );

    expect(response.status).toBe(403);
    expect(response.headers.get("Content-Type")).toBe(
      "application/problem+json; charset=utf-8",
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe(rawProblem);
  });

  it("falla de forma controlada sin fallback a mocks si falta COWORKING_API_URL o API_MODE", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    const missingUrl = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/session", {
        method: "GET",
      }),
      ["auth", "session"],
      {
        env: { NODE_ENV: "production", API_MODE: "proxy" } as NodeJS.ProcessEnv,
        fetchImpl: fetchMock,
      },
    );
    expect(missingUrl.status).toBe(503);
    expect(missingUrl.headers.get("Content-Type")).toContain(
      "application/problem+json",
    );

    const unsetMode = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/session", {
        method: "GET",
      }),
      ["auth", "session"],
      {
        env: { NODE_ENV: "development" } as NodeJS.ProcessEnv,
        fetchImpl: fetchMock,
      },
    );
    expect(unsetMode.status).toBe(503);

    const mockInProd = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/session", {
        method: "GET",
      }),
      ["auth", "session"],
      {
        env: { NODE_ENV: "production", API_MODE: "mock" } as NodeJS.ProcessEnv,
        fetchImpl: fetchMock,
      },
    );
    expect(mockInProd.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("activa mocks solo con API_MODE=mock fuera de producción y verifica no-store en todo el flujo auth", async () => {
    const loginRes = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentNumber: "20232020172",
          password: "clave-temporal-segura",
        }),
      }),
      ["auth", "login"],
      { env: MOCK_ENV },
    );

    expect(loginRes.status).toBe(200);
    expect(loginRes.headers.get("Cache-Control")).toBe("no-store");
    const loginJson = (await loginRes.json()) as { csrfToken: string };
    const cookies = loginRes.headers.getSetCookie();
    expect(cookies).toHaveLength(2);

    const cookieHeader = cookies.map((c) => c.split(";")[0]).join("; ");

    const sessionRes = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/session", {
        method: "GET",
        headers: { Cookie: cookieHeader },
      }),
      ["auth", "session"],
      { env: MOCK_ENV },
    );
    expect(sessionRes.status).toBe(200);
    expect(sessionRes.headers.get("Cache-Control")).toBe("no-store");

    const logoutRes = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/logout", {
        method: "POST",
        headers: {
          Cookie: cookieHeader,
          "X-CSRF-Token": loginJson.csrfToken,
        },
      }),
      ["auth", "logout"],
      { env: MOCK_ENV },
    );
    expect(logoutRes.status).toBe(204);
    expect(logoutRes.headers.get("Cache-Control")).toBe("no-store");

    const sessionAfterLogout = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/session", {
        method: "GET",
        headers: { Cookie: cookieHeader },
      }),
      ["auth", "session"],
      { env: MOCK_ENV },
    );
    expect(sessionAfterLogout.status).toBe(401);
    expect(sessionAfterLogout.headers.get("Content-Type")).toContain(
      "application/problem+json",
    );
  });

  it("aplica cambio obligatorio, revoca otras sesiones al cambiar clave y cierra todas al confirmar logout-all", async () => {
    async function loginAdmin(): Promise<Response> {
      return handleAuthBffRequest(
        new Request("http://localhost:3000/api/v1/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentNumber: "1000000001",
            password: "temporal-admin-2026",
          }),
        }),
        ["auth", "login"],
        { env: MOCK_ENV },
      );
    }

    const firstLogin = await loginAdmin();
    const secondLogin = await loginAdmin();
    const firstCookie = cookieHeaderFrom(firstLogin);
    const secondCookie = cookieHeaderFrom(secondLogin);
    const firstPayload = (await firstLogin.json()) as { csrfToken: string };

    const blockedLogoutAll = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/logout-all", {
        method: "POST",
        headers: {
          Cookie: firstCookie,
          "X-CSRF-Token": firstPayload.csrfToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password: "temporal-admin-2026" }),
      }),
      ["auth", "logout-all"],
      { env: MOCK_ENV },
    );
    expect(blockedLogoutAll.status).toBe(403);
    expect((await blockedLogoutAll.json()).code).toBe("PASSWORD_CHANGE_REQUIRED");

    const samePassword = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/change-password", {
        method: "POST",
        headers: {
          Cookie: firstCookie,
          "X-CSRF-Token": firstPayload.csrfToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          currentPassword: "temporal-admin-2026",
          newPassword: "temporal-admin-2026",
        }),
      }),
      ["auth", "change-password"],
      { env: MOCK_ENV },
    );
    expect(samePassword.status).toBe(422);

    const changed = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/change-password", {
        method: "POST",
        headers: {
          Cookie: firstCookie,
          "X-CSRF-Token": firstPayload.csrfToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          currentPassword: "temporal-admin-2026",
          newPassword: "nueva-clave-admin-2026",
        }),
      }),
      ["auth", "change-password"],
      { env: MOCK_ENV },
    );
    expect(changed.status).toBe(204);

    const revokedSecondSession = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/session", {
        headers: { Cookie: secondCookie },
      }),
      ["auth", "session"],
      { env: MOCK_ENV },
    );
    expect(revokedSecondSession.status).toBe(401);

    const currentSession = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/session", {
        headers: { Cookie: firstCookie },
      }),
      ["auth", "session"],
      { env: MOCK_ENV },
    );
    expect(currentSession.status).toBe(200);
    expect((await currentSession.json()).requiresPasswordChange).toBe(false);

    const logoutAll = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/logout-all", {
        method: "POST",
        headers: {
          Cookie: firstCookie,
          "X-CSRF-Token": firstPayload.csrfToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password: "nueva-clave-admin-2026" }),
      }),
      ["auth", "logout-all"],
      { env: MOCK_ENV },
    );
    expect(logoutAll.status).toBe(204);

    const closedSession = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/session", {
        headers: { Cookie: firstCookie },
      }),
      ["auth", "session"],
      { env: MOCK_ENV },
    );
    expect(closedSession.status).toBe(401);
  });
});
