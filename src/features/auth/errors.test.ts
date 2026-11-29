import { describe, expect, it } from "vitest";
import { ApiProblemError } from "@/lib/api/problem";
import { toAuthErrorView } from "./errors";

function problem(code: string): ApiProblemError {
  return new ApiProblemError({
    type: `https://coworking-ud.local/errors/${code.toLowerCase()}`,
    title: "Error de prueba",
    status: 400,
    detail: "Detalle de prueba",
    instance: "/api/v1/auth/login",
    code,
    requestId: "req_test_1",
    errors: [],
  });
}

describe("toAuthErrorView", () => {
  it("mapea credenciales inválidas conservando código y requestId", () => {
    const error = toAuthErrorView(problem("INVALID_CREDENTIALS"));
    expect(error.code).toBe("INVALID_CREDENTIALS");
    expect(error.requestId).toBe("req_test_1");
    expect(error.description).toContain("Documento o contraseña incorrectos");
  });

  it("mapea cambio obligatorio, sesión expirada y límite de intentos", () => {
    expect(toAuthErrorView(problem("PASSWORD_CHANGE_REQUIRED")).code).toBe(
      "PASSWORD_CHANGE_REQUIRED",
    );
    expect(toAuthErrorView(problem("SESSION_EXPIRED")).title).toBe(
      "Tu sesión expiró",
    );
    expect(toAuthErrorView(problem("RATE_LIMIT_EXCEEDED")).title).toBe(
      "Demasiados intentos",
    );
  });

  it("distingue red y errores desconocidos", () => {
    expect(toAuthErrorView(new TypeError("Failed to fetch")).code).toBe(
      "NETWORK_ERROR",
    );
    expect(toAuthErrorView(new Error("unknown")).code).toBe("UNKNOWN_ERROR");
  });
});
