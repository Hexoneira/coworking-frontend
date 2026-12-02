import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BrandLogo } from "./brand-logo";
import { WorkspaceRow } from "./workspace-row";
import type { DemoRow } from "./demo-data";

const row: DemoRow = {
  id: "PR-001",
  primary: "Proyector",
  secondary: "GLUD",
  details: "Recurso de prueba",
  status: { label: "Disponible", tone: "success" },
  action: "Ver detalle",
};

describe("BrandLogo", () => {
  it("conserva proporción oficial y variantes para ambos temas", () => {
    const html = renderToStaticMarkup(createElement(BrandLogo, { width: 154 }));
    expect(html).toContain('width="520"');
    expect(html).toContain('height="116"');
    expect(html).toContain("width:154px");
    expect(html).toContain("dark:hidden");
    expect(html).toContain("dark:block");
  });
});

describe("WorkspaceRow", () => {
  it("presenta estado y acción en tabla y en lista móvil", () => {
    const table = renderToStaticMarkup(
      createElement(WorkspaceRow, { row, layout: "table", onAction: () => undefined }),
    );
    const list = renderToStaticMarkup(
      createElement(WorkspaceRow, { row, layout: "list", onAction: () => undefined }),
    );
    expect(table).toContain("PR-001");
    expect(table).toContain("Disponible");
    expect(table).toContain("Ver detalle");
    expect(list).toContain("PR-001");
    expect(list).toContain("Ver detalle");
  });
});
