import type { components } from "@/lib/api/schema";

type SessionResponse = components["schemas"]["SessionResponse"];

export function isWorkspaceAdministrator(
  session: Pick<SessionResponse, "user" | "memberships">,
): boolean {
  return (
    session.user.globalRole === "GLOBAL_ADMIN" ||
    session.memberships.some(
      (membership) =>
        membership.groupRole === "GROUP_ADMIN" &&
        membership.status === "ACTIVE",
    )
  );
}

export function getWorkspaceHomePath(
  session: Pick<SessionResponse, "user" | "memberships">,
): "/resumen" | "/carnet" {
  return isWorkspaceAdministrator(session) ? "/resumen" : "/carnet";
}
