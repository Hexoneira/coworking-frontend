import { describe, expect, it } from "vitest";
import { matchAllowedAuthRoute, resolveRoutePath } from "./allowlist";

describe("allowlist", () => {
  it("prioriza rutas estáticas y extrae parámetros de todos los módulos", () => {
    expect(matchAllowedAuthRoute(["spaces", "availability"], "GET")).toMatchObject({
      ok: true,
      path: "/spaces/availability",
      params: {},
    });
    expect(matchAllowedAuthRoute(["groups", "G-GLUD", "objects"], "POST")).toMatchObject({
      ok: true,
      path: "/groups/{groupId}/objects",
      params: { groupId: "G-GLUD" },
    });
    expect(matchAllowedAuthRoute(["reservations", "R001", "review"], "POST")).toMatchObject({
      ok: true,
      path: "/reservations/{reservationId}/review",
      params: { reservationId: "R001" },
    });
    expect(matchAllowedAuthRoute(["incidents", "I001", "annul"], "POST")).toMatchObject({
      ok: true,
      path: "/incidents/{incidentId}/annul",
      params: { incidentId: "I001" },
    });
  });

  it("resuelve parámetros codificados y conserva los métodos del contrato", () => {
    const route = matchAllowedAuthRoute(["loans", "P 001", "return"], "POST");
    expect(route).toMatchObject({ ok: true });
    if (!route.ok) return;
    expect(resolveRoutePath(route)).toBe("/loans/P%20001/return");
    expect(matchAllowedAuthRoute(["reservations", "R001"], "DELETE")).toMatchObject({
      ok: false,
      reason: "METHOD_NOT_ALLOWED",
    });
  });
});
