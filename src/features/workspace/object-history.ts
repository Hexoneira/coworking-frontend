import type { components } from "@/lib/api/schema";

type ObjectHistoryEntry = components["schemas"]["ObjectHistoryEntry"];

const OBJECT_STATUSES: ReadonlySet<string> = new Set([
  "AVAILABLE",
  "ON_LOAN",
  "MAINTENANCE",
  "RESERVED",
  "RETIRED",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isObjectStatus(value: unknown): value is ObjectHistoryEntry["status"] {
  return typeof value === "string" && OBJECT_STATUSES.has(value);
}

function isObjectHistoryEntry(value: unknown): value is ObjectHistoryEntry {
  return isRecord(value) &&
    isObjectStatus(value.status) &&
    typeof value.changedAt === "string" &&
    typeof value.observations === "string";
}

export function normalizeObjectHistory(response: unknown): ObjectHistoryEntry[] | null {
  const items = Array.isArray(response)
    ? response
    : isRecord(response) && Array.isArray(response.items)
      ? response.items
      : null;

  if (!items) return null;

  const entries: ObjectHistoryEntry[] = [];
  for (const item of items) {
    if (isObjectHistoryEntry(item)) {
      entries.push(item);
      continue;
    }

    if (
      !isRecord(item) ||
      !isObjectStatus(item.newStatus) ||
      typeof item.changedAt !== "string" ||
      typeof item.observations !== "string"
    ) {
      return null;
    }

    entries.push({
      status: item.newStatus,
      changedAt: item.changedAt,
      observations: item.observations,
    });
  }

  return entries;
}
