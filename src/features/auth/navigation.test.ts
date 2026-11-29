import { describe, expect, it } from "vitest";
import {
  PASSWORD_CHANGE_PATH,
  getSafeReturnUrl,
  resolveProxyRedirect,
} from "./navigation";

describe("getSafeReturnUrl", () => {
  it("conserva rutas internas con query y hash", () => {
    expect(getSafeReturnUrl("/carnet?periodo=2026-3#qr")).toBe(
      "/carnet?periodo=2026-3#qr",
    );
  });

  it("rechaza URLs externas, protocolos relativos y rutas de autenticación", () => {
    expect(getSafeReturnUrl("https://attacker.test")).toBe("/");
    expect(getSafeReturnUrl("//attacker.test")).toBe("/");
    expect(getSafeReturnUrl("/\\attacker.test")).toBe("/");
    expect(getSafeReturnUrl("/login")).toBe("/");
    expect(getSafeReturnUrl("/cambiar-clave")).toBe("/");
  });
});

describe("PASSWORD_CHANGE_PATH", () => {
  it("usa la ruta interna de cambio obligatorio", () => {
    expect(PASSWORD_CHANGE_PATH).toBe("/cambiar-clave");
  });
});

describe("resolveProxyRedirect", () => {
  it("permite rutas públicas incluso cuando hay una cookie de sesión", () => {
    expect(resolveProxyRedirect("/pase/invitado", false)).toBeNull();
    expect(resolveProxyRedirect("/login", false)).toBeNull();
    expect(resolveProxyRedirect("/login", true)).toBeNull();
  });

  it("redirige la raíz al login cuando no existe cookie de sesión", () => {
    expect(resolveProxyRedirect("/", false)).toBe(
      `/login?returnUrl=${encodeURIComponent("/")}`,
    );
  });

  it("redirige una ruta privada sin cookie conservando su destino", () => {
    expect(resolveProxyRedirect("/carnet", false, "?periodo=2026-3")).toBe(
      `/login?returnUrl=${encodeURIComponent("/carnet?periodo=2026-3")}`,
    );
  });

  it("permite rutas privadas con cookie y protege cambiar clave sin cookie", () => {
    expect(resolveProxyRedirect("/carnet", true)).toBeNull();
    expect(resolveProxyRedirect("/cambiar-clave", false)).toBe(
      `/login?returnUrl=${encodeURIComponent("/cambiar-clave")}`,
    );
  });
});
