import { describe, expect, it } from "vitest";
import { changePasswordSchema, loginSchema } from "./schemas";

describe("loginSchema", () => {
  it("acepta documento y contraseña válidos", () => {
    const result = loginSchema.safeParse({
      documentNumber: "20232020172",
      password: "clave-temporal-segura",
    });
    expect(result.success).toBe(true);
  });

  it("acepta códigos universitarios alfanuméricos", () => {
    expect(
      loginSchema.safeParse({ documentNumber: "U001", password: "x" }).success,
    ).toBe(true);
  });

  it("rechaza documentos vacíos", () => {
    expect(
      loginSchema.safeParse({ documentNumber: "", password: "x" }).success,
    ).toBe(false);
    expect(
      loginSchema.safeParse({ documentNumber: "   ", password: "x" }).success,
    ).toBe(false);
  });

  it("rechaza una contraseña vacía o demasiado larga", () => {
    expect(
      loginSchema.safeParse({ documentNumber: "12345", password: "" }).success,
    ).toBe(false);
    expect(
      loginSchema.safeParse({ documentNumber: "12345", password: "x".repeat(129) })
        .success,
    ).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  it("acepta una contraseña nueva válida y su confirmación", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "clave-anterior-2026",
      newPassword: "clave-nueva-2026",
      confirmNewPassword: "clave-nueva-2026",
    });
    expect(result.success).toBe(true);
  });

  it("rechaza una contraseña nueva corta", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "clave-anterior-2026",
      newPassword: "corta",
      confirmNewPassword: "corta",
    });
    expect(result.success).toBe(false);
  });

  it("rechaza confirmaciones distintas y reutilizar la contraseña actual", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "clave-anterior-2026",
        newPassword: "clave-nueva-2026",
        confirmNewPassword: "otra-clave-2026",
      }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "clave-anterior-2026",
        newPassword: "clave-anterior-2026",
        confirmNewPassword: "clave-anterior-2026",
      }).success,
    ).toBe(false);
  });
});
