import type { components } from "@/lib/api/schema";

export type Incident = components["schemas"]["Incident"];
export type NewIncident = Omit<Incident, "id" | "status" | "sanctionEndsAt">;
export type IncidentType = components["schemas"]["IncidentType"];
export type IncidentStatus = components["schemas"]["IncidentStatus"];
export type ResponsibilityBasis = components["schemas"]["ResponsibilityBasis"];

const incidents = new Map<string, Incident>();
let sequence = 1;

export function createIncidentRecord(input: NewIncident): Incident {
  const incident: Incident = {
    ...input,
    id: `M${String(sequence).padStart(3, "0")}`,
    status: "UNDER_REVIEW",
    sanctionEndsAt: null,
  };
  sequence += 1;
  incidents.set(incident.id, incident);
  return { ...incident };
}

export function listIncidentRecords(): Incident[] {
  return [...incidents.values()].map((incident) => ({ ...incident }));
}

export function getIncidentRecord(incidentId: string): Incident | null {
  const incident = incidents.get(incidentId);
  return incident ? { ...incident } : null;
}

export function saveIncidentRecord(incident: Incident): Incident {
  incidents.set(incident.id, { ...incident });
  return { ...incident };
}

export function resetIncidentMockState(): void {
  incidents.clear();
  sequence = 1;
}

export function getActiveSanctionsForUser(userId: string): Incident[] {
  const now = new Date();
  return [...incidents.values()]
    .filter(
      (incident) =>
        incident.responsibleUserId === userId &&
        incident.status === "ACTIVE" &&
        (incident.sanctionEndsAt === null || new Date(incident.sanctionEndsAt) > now),
    )
    .map((incident) => ({ ...incident }));
}

export function hasActiveSanction(userId: string): boolean {
  return getActiveSanctionsForUser(userId).length > 0;
}

export function hasActiveNoautSanction(userId: string): boolean {
  const now = new Date();
  return [...incidents.values()].some(
    (incident) =>
      incident.responsibleUserId === userId &&
      incident.type === "NOAUT" &&
      incident.status === "ACTIVE" &&
      (incident.sanctionEndsAt === null || new Date(incident.sanctionEndsAt) > now),
  );
}

export function getActiveSanctions(): Incident[] {
  const now = new Date();
  return [...incidents.values()]
    .filter(
      (incident) =>
        incident.status === "ACTIVE" &&
        (incident.sanctionEndsAt === null || new Date(incident.sanctionEndsAt) > now),
    )
    .map((incident) => ({ ...incident }));
}