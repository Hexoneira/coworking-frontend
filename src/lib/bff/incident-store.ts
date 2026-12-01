import type { components } from "@/lib/api/schema";

export type Incident = components["schemas"]["Incident"];
export type NewIncident = Omit<Incident, "id" | "status" | "sanctionEndsAt">;

const incidents = new Map<string, Incident>();
let sequence = 1;

export function createIncidentRecord(input: NewIncident): Incident {
  const incident: Incident = {
    ...input,
    id: `INC-${String(sequence).padStart(3, "0")}`,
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
