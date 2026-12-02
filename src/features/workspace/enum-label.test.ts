import { describe, expect, it } from "vitest";
import { getWorkspaceEnumLabel } from "./enum-label";

describe("getWorkspaceEnumLabel", () => {
  it("traduce los estados y roles del contrato que se muestran al usuario", () => {
    expect(getWorkspaceEnumLabel("PENDING")).toBe("Pendiente");
    expect(getWorkspaceEnumLabel("GROUP_ADMIN")).toBe("Administración de grupo");
    expect(getWorkspaceEnumLabel("MEETING_ROOM")).toBe("Sala de reuniones");
    expect(getWorkspaceEnumLabel("APPROVED")).toBe("Confirmada");
    expect(getWorkspaceEnumLabel("CONFIRMED")).toBe("Confirmada");
  });

  it("conserva valores nuevos mientras se añade su traducción", () => {
    expect(getWorkspaceEnumLabel("NEW_VALUE")).toBe("NEW_VALUE");
  });
});
