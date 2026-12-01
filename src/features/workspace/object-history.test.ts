import { describe, expect, it } from "vitest";
import { normalizeObjectHistory } from "./object-history";

describe("normalizeObjectHistory", () => {
  it("preserves the OpenAPI array response", () => {
    const history = [{
      status: "AVAILABLE" as const,
      changedAt: "2026-11-27T14:30:00Z",
      observations: "Recurso recibido",
    }];

    expect(normalizeObjectHistory(history)).toEqual(history);
  });

  it("normalizes the paginated response returned by the real API", () => {
    expect(normalizeObjectHistory({
      items: [{
        id: "history-1",
        objectId: "E001",
        changedAt: "2026-11-27T14:30:00Z",
        previousStatus: "MAINTENANCE",
        newStatus: "AVAILABLE",
        observations: "Recurso recibido",
        reportedBy: "U002",
      }],
      page: 1,
      pageSize: 100,
      totalItems: 1,
      totalPages: 1,
    })).toEqual([{
      status: "AVAILABLE",
      changedAt: "2026-11-27T14:30:00Z",
      observations: "Recurso recibido",
    }]);
  });

  it("rejects malformed entries instead of rendering them as empty history", () => {
    expect(normalizeObjectHistory({ items: [{ newStatus: "UNKNOWN" }] })).toBeNull();
  });
});
