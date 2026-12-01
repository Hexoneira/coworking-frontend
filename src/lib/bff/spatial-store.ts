import type { components } from "@/lib/api/schema";

export type Space = components["schemas"]["Space"];

const spaces = new Map<string, Space>([
  [
    "ESP01",
    {
      id: "ESP01",
      name: "Sala de Juntas Principal",
      type: "MEETING_ROOM",
      capacity: 8,
      usageMode: "RESERVABLE",
      operationalStatus: "OPERATIONAL",
      locationId: "D001",
    },
  ],
  [
    "ESP02",
    {
      id: "ESP02",
      name: "Área de Coworking",
      type: "COWORKING",
      capacity: 24,
      usageMode: "FREE_ACCESS",
      operationalStatus: "OPERATIONAL",
      locationId: "D001",
    },
  ],
]);

export function listSpaceRecords(): Space[] {
  return [...spaces.values()].map((space) => ({ ...space }));
}

export function getSpaceRecord(spaceId: string): Space | null {
  const space = spaces.get(spaceId);
  return space ? { ...space } : null;
}

export function saveSpaceRecord(space: Space): Space {
  spaces.set(space.id, { ...space });
  return { ...space };
}

export function resetSpatialMockState(): void {
  for (const spaceId of [...spaces.keys()]) {
    if (spaceId !== "ESP01" && spaceId !== "ESP02") spaces.delete(spaceId);
  }
  saveSpaceRecord({
    id: "ESP01",
    name: "Sala de Juntas Principal",
    type: "MEETING_ROOM",
    capacity: 8,
    usageMode: "RESERVABLE",
    operationalStatus: "OPERATIONAL",
    locationId: "D001",
  });
  saveSpaceRecord({
    id: "ESP02",
    name: "Área de Coworking",
    type: "COWORKING",
    capacity: 24,
    usageMode: "FREE_ACCESS",
    operationalStatus: "OPERATIONAL",
    locationId: "D001",
  });
}
