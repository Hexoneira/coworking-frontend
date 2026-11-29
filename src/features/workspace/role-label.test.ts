import { describe, expect, it } from "vitest";
import type { components } from "@/lib/api/schema";
import { getWorkspaceRoleLabel } from "./role-label";

type Session = Pick<components["schemas"]["SessionResponse"], "user" | "memberships">;

const baseSession: Session = {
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
};

describe("getWorkspaceRoleLabel", () => {
  it("prioriza el rol global", () => {
    const session: Session = {
      ...baseSession,
      user: { ...baseSession.user, globalRole: "GLOBAL_ADMIN" },
    };
    expect(getWorkspaceRoleLabel(session)).toBe("Administración global");
  });

  it("reconoce al administrador de grupo", () => {
    const session: Session = {
      ...baseSession,
      memberships: [
        {
          groupId: "G-AZUL",
          groupName: "GLUD",
          groupRole: "GROUP_ADMIN",
          status: "ACTIVE",
        },
      ],
    };
    expect(getWorkspaceRoleLabel(session, session.memberships[0])).toBe(
      "Administración de grupo",
    );
  });

  it("permite personalizar la etiqueta de miembro", () => {
    expect(getWorkspaceRoleLabel(baseSession, undefined, "Miembro de la comunidad")).toBe(
      "Miembro de la comunidad",
    );
  });
});
