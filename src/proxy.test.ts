import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import proxy from "./proxy";

describe("proxy", () => {
  it("acepta la cookie session definida por el contrato", () => {
    const response = proxy(
      new NextRequest("http://localhost:3000/resumen", {
        headers: { Cookie: "session=opaque-session" },
      }),
    );

    expect(response.headers.get("location")).toBeNull();
  });

  it("no acepta la cookie heredada cud_session como acceso", () => {
    const response = proxy(
      new NextRequest("http://localhost:3000/resumen", {
        headers: { Cookie: "cud_session=legacy-session" },
      }),
    );

    expect(response.headers.get("location")).toContain("/login");
  });
});
