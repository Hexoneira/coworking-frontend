import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PasswordField } from "./password-field";
import { PlantaComun } from "./planta-comun";
import { BrandPanel } from "./brand-panel";
import { ModuleStrip } from "./module-strip";
import { ServerErrorAlert } from "./server-error-alert";
import { AuthSubmitButton } from "./auth-submit-button";
import { AuthShell } from "./auth-shell";
import { ThemeToggle } from "@/components/shared/theme-toggle";

describe("PasswordField", () => {
  it("renderiza la contraseña oculta con toggle accesible de 44px", () => {
    const html = renderToStaticMarkup(
      createElement(PasswordField, { label: "Contraseña" }),
    );
    expect(html).toContain('type="password"');
    expect(html).toContain('aria-label="Mostrar contraseña"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("h-11 w-11");
    expect(html).toContain("cud-field--trailing");
  });

  it("expone el error con role alert y aria-invalid", () => {
    const html = renderToStaticMarkup(
      createElement(PasswordField, { label: "Contraseña", error: "Requerida" }),
    );
    expect(html).toContain('aria-invalid="true"');
    expect(html).toMatch(/aria-describedby="[^"]+-error"/);
    expect(html).toContain("Requerida");
  });

  it("asocia la etiqueta al campo y respeta el autocomplete", () => {
    const html = renderToStaticMarkup(
      createElement(PasswordField, {
        label: "Nueva contraseña",
        id: "new-password",
        autoComplete: "new-password",
      }),
    );
    expect(html).toContain('for="new-password"');
    expect(html).toContain('id="new-password"');
    expect(html).toContain('autoComplete="new-password"');
  });
});

describe("PlantaComun", () => {
  it("usa geometría modular sin círculos y es decorativa", () => {
    const html = renderToStaticMarkup(createElement(PlantaComun));
    expect(html).toContain("<rect");
    expect(html).not.toContain("<circle");
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("var(--cud-hero-accent)");
  });

  it("incluye la línea de acceso punteada cuando se solicita", () => {
    const html = renderToStaticMarkup(
      createElement(PlantaComun, { withAccessLine: true }),
    );
    expect(html).toContain("stroke-dasharray");
    expect(html).toContain("data-access-origin");
    expect(html).not.toContain("<circle");
  });
});

describe("BrandPanel", () => {
  it("mantiene el tagline oficial en el login", () => {
    const html = renderToStaticMarkup(createElement(BrandPanel, { variant: "login" }));
    expect(html).toContain("Un espacio común.");
    expect(html).toContain("Trabajo que deja");
    expect(html).toContain("huella.");
    expect(html).toContain("LA PLANTA COMÚN");
    expect(html).toContain("/brand/logo-inverso.svg");
    expect(html).toContain("bg-cud-auth-panel");
    expect(html).toContain("TERCER PISO ADMINISTRATIVO");
  });

  it("explica el cambio obligatorio sin copiar el login", () => {
    const html = renderToStaticMarkup(createElement(BrandPanel, { variant: "change" }));
    expect(html).toContain("contraseña actual es temporal");
    expect(html).not.toContain("Un espacio común. Trabajo que deja huella.");
  });
});

describe("AuthShell", () => {
  it("prioriza el formulario antes del contenido editorial en el orden del documento", () => {
    const html = renderToStaticMarkup(
      createElement(AuthShell, {
        variant: "login",
      }, createElement("div", null, "Formulario principal")),
    );
    expect(html.indexOf("Formulario principal")).toBeLessThan(
      html.indexOf("LA PLANTA COMÚN"),
    );
    expect(html).toContain("/brand/logo-horizontal.svg");
    expect(html).toContain("/brand/logo-inverso.svg");
    expect(html).toContain("grid-cols-1");
    expect(html).toContain("xl:grid-cols-2");
  });
});

describe("ThemeToggle", () => {
  it("usa un icono con nombre accesible y un target táctil de 48px", () => {
    const html = renderToStaticMarkup(createElement(ThemeToggle));
    expect(html).toContain('aria-label="Cambiar a modo oscuro"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("!h-12 !min-h-12 !w-12");
    expect(html).not.toContain("Cambiar a modo oscuro</button>");
  });
});

describe("ModuleStrip", () => {
  it("compone la franja modular sin círculos", () => {
    const html = renderToStaticMarkup(createElement(ModuleStrip));
    expect(html).toContain("border-dashed");
    expect(html).not.toContain("<circle");
    expect(html).toContain("var(--cud-accent)");
  });
});

describe("ServerErrorAlert", () => {
  it("anuncia el error con código y descripción accionable", () => {
    const html = renderToStaticMarkup(
      createElement(ServerErrorAlert, {
        error: {
          title: "No pudimos validar tus datos",
          description: "Documento o contraseña incorrectos.",
          code: "INVALID_CREDENTIALS",
          requestId: "req_test",
        },
      }),
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain("INVALID_CREDENTIALS");
    expect(html).toContain("req_test");
  });
});

describe("AuthSubmitButton", () => {
  it("presenta la acción principal en estado inicial", () => {
    const html = renderToStaticMarkup(
      createElement(AuthSubmitButton, {
        isSubmitting: false,
        idleLabel: "Ingresar",
        pendingLabel: "Ingresando...",
        statusMessage: "Validando...",
      }),
    );
    expect(html).toContain('type="submit"');
    expect(html).toContain("Ingresar");
    expect(html).not.toContain("animate-spin");
  });

  it("desactiva la acción y anuncia el estado de envío", () => {
    const html = renderToStaticMarkup(
      createElement(AuthSubmitButton, {
        isSubmitting: true,
        idleLabel: "Ingresar",
        pendingLabel: "Ingresando...",
        statusMessage: "Validando...",
      }),
    );
    expect(html).toContain("disabled");
    expect(html).toContain("Ingresando...");
    expect(html).toContain("Validando...");
    expect(html).toContain("animate-spin");
  });
});
