import { describe, expect, it, vi } from "vitest";
import { ApiProblemError, createApiClient } from "./client";

function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  const status = init.status ?? 200;
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && status !== 204) {
    headers.set("Content-Type", "application/json");
  }
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers,
  });
}

describe("createApiClient", () => {
  it("usa /api/v1, credentials same-origin, cache no-store, X-Request-Id y serializa params/query", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse(
        {
          items: [],
          page: 2,
          pageSize: 10,
          totalItems: 0,
          totalPages: 0,
        },
        { headers: { "X-Request-Id": "req_server_1" } },
      ),
    );

    const client = createApiClient({ fetchImpl: fetchMock });
    const result = await client.requestWithMeta("get", "/loans", {
      query: { page: 2, pageSize: 10, open: true },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/loans?page=2&pageSize=10&open=true");
    expect(init?.method).toBe("GET");
    expect(init?.credentials).toBe("same-origin");
    expect(init?.cache).toBe("no-store");

    const headers = new Headers(init?.headers);
    expect(headers.get("X-Request-Id")).toMatch(/^req_/);
    expect(headers.get("X-CSRF-Token")).toBeNull();
    expect(result.requestId).toBe("req_server_1");
  });

  it("codifica parámetros de ruta en endpoints parametrizados", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        groupId: "G/AZUL",
        userId: "U 001",
        groupRole: "MEMBER",
        status: "ACTIVE",
        startedAt: "2026-11-27T14:30:00Z",
        history: [],
      }),
    );

    const client = createApiClient({ fetchImpl: fetchMock });
    await client.get("/groups/{groupId}/memberships/{userId}", {
      params: { groupId: "G/AZUL", userId: "U 001" },
    });

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/groups/G%2FAZUL/memberships/U%20001");
  });

  it("gestiona X-CSRF-Token en memoria sin tocar localStorage y lo omite en login o Bearer", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          user: {
            id: "U001",
            documentNumber: "20232020172",
            firstName: "Juan",
            lastName: "Quintero",
            email: "juan@example.edu.co",
            globalRole: "MEMBER",
            primaryGroupId: "G-AZUL",
            active: true,
            createdAt: "2026-11-27T14:30:00Z",
          },
          memberships: [],
          requiresPasswordChange: false,
          csrfToken: "csrf_opaco_123",
        }),
      )
      .mockResolvedValueOnce(jsonResponse(undefined, { status: 204 }))
      .mockResolvedValueOnce(
        jsonResponse({
          qrToken: "qr_opaco",
          expiresAt: "2026-11-27T14:31:00Z",
          subjectType: "GUEST",
        }),
      );

    const client = createApiClient({ fetchImpl: fetchMock });

    await client.post("/auth/login", {
      body: { documentNumber: "20232020172", password: "clave-segura-123" },
    });
    expect(
      new Headers(fetchMock.mock.calls[0][1]?.headers).get("X-CSRF-Token"),
    ).toBeNull();
    expect(client.getCsrfToken()).toBe("csrf_opaco_123");

    await client.post("/auth/logout");
    expect(
      new Headers(fetchMock.mock.calls[1][1]?.headers).get("X-CSRF-Token"),
    ).toBe("csrf_opaco_123");

    await client.post("/guest-pass/access-credential", {
      headers: { Authorization: "Bearer pase_secreto" },
    });
    const guestHeaders = new Headers(fetchMock.mock.calls[2][1]?.headers);
    expect(guestHeaders.get("Authorization")).toBe("Bearer pase_secreto");
    expect(guestHeaders.get("X-CSRF-Token")).toBeNull();

    client.clearSessionState();
    expect(client.getCsrfToken()).toBeNull();
  });

  it("prioriza el CSRF vigente de la cookie sobre una copia anterior en memoria", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse(undefined, { status: 204 }),
    );
    const client = createApiClient({
      fetchImpl: fetchMock,
      getCsrfToken: () => "csrf_cookie_vigente",
    });
    client.setCsrfToken("csrf_memoria_anterior");

    await client.post("/auth/logout");

    expect(
      new Headers(fetchMock.mock.calls[0][1]?.headers).get("X-CSRF-Token"),
    ).toBe("csrf_cookie_vigente");
  });

  it("reutiliza Idempotency-Key en reintentos transitorios y la renueva solo para una intención nueva", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(
        jsonResponse(
          {
            type: "https://coworking-ud.local/errors/unavailable",
            title: "Servicio no disponible",
            status: 503,
            detail: "Intente nuevamente",
            instance: "/api/v1/loans",
            code: "SERVICE_UNAVAILABLE",
            requestId: "req_retry_1",
            errors: [],
          },
          {
            status: 503,
            headers: { "Content-Type": "application/problem+json" },
          },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            id: "P001",
            objectId: "E001",
            objectName: "Portátil",
            ownerGroupId: "G-AZUL",
            borrowerId: "U001",
            borrowerGroupId: "G-AZUL",
            loanKind: "INTERNAL",
            startedAt: "2026-11-27T14:30:00Z",
            dueAt: "2026-12-01T14:30:00Z",
            returnedAt: null,
            status: "ACTIVE",
          },
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            id: "P002",
            objectId: "E002",
            objectName: "Monitor",
            ownerGroupId: "G-AZUL",
            borrowerId: "U001",
            borrowerGroupId: "G-AZUL",
            loanKind: "INTERNAL",
            startedAt: "2026-11-27T14:35:00Z",
            dueAt: "2026-12-01T14:35:00Z",
            returnedAt: null,
            status: "ACTIVE",
          },
          { status: 201 },
        ),
      );

    const client = createApiClient({ fetchImpl: fetchMock });
    client.setCsrfToken("csrf_1");

    const loanPayload = {
      objectId: "E001",
      dueAt: "2026-12-01T14:30:00Z",
    };

    await expect(
      client.post("/loans", {
        idempotencyOperation: "create-loan",
        body: loanPayload,
      }),
    ).rejects.toThrow(TypeError);

    await expect(
      client.post("/loans", {
        idempotencyOperation: "create-loan",
        body: loanPayload,
      }),
    ).rejects.toBeInstanceOf(ApiProblemError);

    await client.post("/loans", {
      idempotencyOperation: "create-loan",
      body: loanPayload,
    });

    const keyAttempt1 = new Headers(fetchMock.mock.calls[0][1]?.headers).get(
      "Idempotency-Key",
    );
    const keyAttempt2 = new Headers(fetchMock.mock.calls[1][1]?.headers).get(
      "Idempotency-Key",
    );
    const keyAttempt3 = new Headers(fetchMock.mock.calls[2][1]?.headers).get(
      "Idempotency-Key",
    );

    expect(keyAttempt1).toBeTruthy();
    expect(keyAttempt2).toBe(keyAttempt1);
    expect(keyAttempt3).toBe(keyAttempt1);

    await client.post("/loans", {
      idempotencyOperation: "create-loan",
      body: { objectId: "E002", dueAt: "2026-12-01T14:35:00Z" },
    });
    const keyNewIntention = new Headers(
      fetchMock.mock.calls[3][1]?.headers,
    ).get("Idempotency-Key");

    expect(keyNewIntention).toBeTruthy();
    expect(keyNewIntention).not.toBe(keyAttempt1);
  });

  it("preserva status, code, requestId, errors e Idempotent-Replay al parsear application/problem+json", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            type: "https://coworking-ud.local/errors/validation",
            title: "Error de validación",
            status: 422,
            detail: "Revisa los campos enviados.",
            instance: "/api/v1/reservations",
            code: "VALIDATION_ERROR",
            requestId: "req_val_99",
            errors: [
              { field: "endsAt", message: "Debe ser posterior al inicio" },
            ],
          },
          {
            status: 422,
            headers: {
              "Content-Type": "application/problem+json; charset=utf-8",
              "X-Request-Id": "req_val_99",
            },
          },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            type: "https://coworking-ud.local/errors/loan-limit-exceeded",
            title: "Límite de préstamos alcanzado",
            status: 409,
            detail: "El usuario ya tiene tres préstamos sin devolver.",
            instance: "/api/v1/loans",
            code: "LOAN_LIMIT_EXCEEDED",
            requestId: "req_409_1",
            errors: [],
          },
          {
            status: 409,
            headers: {
              "Content-Type": "application/problem+json",
              "Idempotent-Replay": "false",
            },
          },
        ),
      )
      .mockResolvedValueOnce(
        new Response("Bad Gateway", {
          status: 502,
          statusText: "Bad Gateway",
          headers: {
            "Content-Type": "text/plain",
            "X-Request-Id": "req_gw_502",
          },
        }),
      );

    const client = createApiClient({ fetchImpl: fetchMock });
    client.setCsrfToken("csrf_errors");

    try {
      await client.post("/reservations", {
        idempotencyOperation: "create-reservation",
        body: {
          spaceId: "ESP01",
          startsAt: "2026-11-28T16:00:00Z",
          endsAt: "2026-11-28T15:00:00Z",
          attendeeCount: 4,
          reason: "Reunión",
        },
      });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ApiProblemError);
      const problem = error as ApiProblemError;
      expect(problem.status).toBe(422);
      expect(problem.code).toBe("VALIDATION_ERROR");
      expect(problem.requestId).toBe("req_val_99");
      expect(problem.errors).toEqual([
        { field: "endsAt", message: "Debe ser posterior al inicio" },
      ]);
      expect(problem.idempotentReplay).toBe(false);
    }

    try {
      await client.post("/loans", {
        idempotencyOperation: "loan-conflict",
        body: { objectId: "E001", dueAt: "2026-12-01T14:30:00Z" },
      });
      expect.unreachable();
    } catch (error) {
      const problem = error as ApiProblemError;
      expect(problem.status).toBe(409);
      expect(problem.code).toBe("LOAN_LIMIT_EXCEEDED");
      expect(problem.idempotentReplay).toBe(false);
      expect(client.idempotency.peek("loan-conflict")).toBeUndefined();
    }

    try {
      await client.get("/health/ready");
      expect.unreachable();
    } catch (error) {
      const problem = error as ApiProblemError;
      expect(problem.status).toBe(502);
      expect(problem.code).toBe("HTTP_ERROR");
      expect(problem.requestId).toBe("req_gw_502");
      expect(problem.errors).toEqual([]);
    }
  });

  it("exige una clave de idempotencia en operaciones críticas", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = createApiClient({ fetchImpl: fetchMock });
    client.setCsrfToken("csrf_idempotency");

    await expect(
      client.post("/loans", {
        body: { objectId: "E001", dueAt: "2026-12-01T14:30:00Z" },
      }),
    ).rejects.toThrow("idempotencyOperation o idempotencyKey");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("exige CSRF en mutaciones protegidas y no lo omite por Authorization fuera de guest-pass", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = createApiClient({ fetchImpl: fetchMock });

    await expect(client.post("/auth/logout")).rejects.toThrow("token CSRF");
    await expect(
      client.post("/auth/logout", {
        headers: { Authorization: "Bearer token-cualquiera" },
      }),
    ).rejects.toThrow("token CSRF");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
