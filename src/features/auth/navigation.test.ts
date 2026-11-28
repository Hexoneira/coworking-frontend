import { describe, expect, it } from "vitest";
import {
  getPostLoginPath,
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

describe("getPostLoginPath", () => {
  it("prioriza el cambio obligatorio de contraseña", () => {
    expect(getPostLoginPath(true, "/carnet")).toBe("/cambiar-clave");
    expect(getPostLoginPath(false, "/carnet")).toBe("/carnet");
  });
});

describe("resolveProxyRedirect", () => {
  it("permite rutas públicas y evita bucles en login", () => {
    expect(resolveProxyRedirect("/", false)).toBeNull();
    expect(resolveProxyRedirect("/pase/invitado", false)).toBeNull();
    expect(resolveProxyRedirect("/login", false)).toBeNull();
    expect(resolveProxyRedirect("/login", true)).toBe("/");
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
