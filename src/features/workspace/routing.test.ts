import { describe, expect, it } from "vitest";
import type { components } from "@/lib/api/schema";
import { getWorkspaceHomePath, isWorkspaceAdministrator } from "./routing";

type WorkspaceIdentity = Pick<
  components["schemas"]["SessionResponse"],
  "user" | "memberships"
>;

const memberSession = {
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
} satisfies WorkspaceIdentity;

describe("workspace routing", () => {
  it("directs members to their digital credential", () => {
    expect(getWorkspaceHomePath(memberSession)).toBe("/carnet");
    expect(isWorkspaceAdministrator(memberSession)).toBe(false);
  });

  it("directs active group administrators to the operational summary", () => {
    const adminSession = {
      ...memberSession,
      memberships: [
        {
          groupId: "G-AZUL",
          groupName: "GLUD",
          groupRole: "GROUP_ADMIN",
          status: "ACTIVE",
        },
      ],
    } satisfies WorkspaceIdentity;

    expect(getWorkspaceHomePath(adminSession)).toBe("/resumen");
    expect(isWorkspaceAdministrator(adminSession)).toBe(true);
  });

  it("does not grant administration from a suspended membership", () => {
    const suspendedSession = {
      ...memberSession,
      memberships: [
        {
          groupId: "G-AZUL",
          groupName: "GLUD",
          groupRole: "GROUP_ADMIN",
          status: "SUSPENDED",
        },
      ],
    } satisfies WorkspaceIdentity;

    expect(getWorkspaceHomePath(suspendedSession)).toBe("/carnet");
    expect(isWorkspaceAdministrator(suspendedSession)).toBe(false);
  });
});
