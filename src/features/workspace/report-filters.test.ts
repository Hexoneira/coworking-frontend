import { describe, expect, it } from "vitest";
import { filterPresenceByWindow } from "./report-filters";

describe("filterPresenceByWindow", () => {
  it("keeps overlapping and ongoing visits but excludes records outside the interval", () => {
    const items = [
      {
        subjectType: "MEMBER" as const,
        subjectId: "ongoing",
        displayName: "Ongoing",
        entryAt: "2026-12-01T09:00:00Z",
        exitAt: null,
        hostId: "U001",
      },
      {
        subjectType: "MEMBER" as const,
        subjectId: "overlap",
        displayName: "Overlap",
        entryAt: "2026-12-01T09:50:00Z",
        exitAt: "2026-12-01T10:10:00Z",
        hostId: "U001",
      },
      {
        subjectType: "MEMBER" as const,
        subjectId: "ended-at-start",
        displayName: "Ended at start",
        entryAt: "2026-12-01T09:00:00Z",
        exitAt: "2026-12-01T10:00:00Z",
        hostId: "U001",
      },
      {
        subjectType: "MEMBER" as const,
        subjectId: "after-window",
        displayName: "After window",
        entryAt: "2026-12-01T11:01:00Z",
        exitAt: "2026-12-01T11:20:00Z",
        hostId: "U001",
      },
    ];

    const filtered = filterPresenceByWindow(
      items,
      "2026-12-01T10:00:00Z",
      "2026-12-01T11:00:00Z",
      Date.parse("2026-12-01T12:00:00Z"),
    );

    expect(filtered.map((item) => item.subjectId)).toEqual(["ongoing", "overlap"]);
  });
});
