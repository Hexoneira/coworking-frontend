import type { components } from "@/lib/api/schema";

type SessionResponse = components["schemas"]["SessionResponse"];
type Membership = SessionResponse["memberships"][number];

export function getWorkspaceRoleLabel(
  session: Pick<SessionResponse, "user" | "memberships">,
  membership?: Membership,
  memberLabel = "Miembro",
): string {
  if (session.user.globalRole === "GLOBAL_ADMIN") {
    return "Administración global";
  }
  if (membership?.groupRole === "GROUP_ADMIN") {
    return "Administración de grupo";
  }
  return memberLabel;
}
