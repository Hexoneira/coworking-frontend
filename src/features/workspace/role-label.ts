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
  const staffLabels: Record<string, string> = {
    RECEPTIONIST: "Recepción",
    SUPERVISOR: "Supervisión",
    AUDITOR: "Auditoría",
  };
  if (staffLabels[session.user.globalRole]) return staffLabels[session.user.globalRole];
  if (session.user.globalRole === "GROUP_ADMIN" || membership?.groupRole === "GROUP_ADMIN") {
    return "Administración de grupo";
  }
  return memberLabel;
}
