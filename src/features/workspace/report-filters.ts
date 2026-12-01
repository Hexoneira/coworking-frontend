import type { components } from "@/lib/api/schema";

type PresenceItem = components["schemas"]["PresenceReportResponse"]["items"][number];

export function filterPresenceByWindow(
  items: readonly PresenceItem[],
  from: string,
  to: string,
  now = Date.now(),
): PresenceItem[] {
  const windowStart = Date.parse(from);
  const windowEnd = Date.parse(to);
  if (!Number.isFinite(windowStart) || !Number.isFinite(windowEnd) || windowStart >= windowEnd) {
    return [];
  }

  return items.filter((item) => {
    const entryAt = Date.parse(item.entryAt);
    const exitAt = item.exitAt === null ? now : Date.parse(item.exitAt);
    return Number.isFinite(entryAt) &&
      Number.isFinite(exitAt) &&
      entryAt <= windowEnd &&
      exitAt > windowStart;
  });
}
