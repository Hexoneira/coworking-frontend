import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/client";
import { countCurrentGroupAdministrators, fetchGroupAdministrators } from "./use-group-memberships";

vi.mock("@/lib/api/client", () => ({
  apiClient: { get: vi.fn().mockResolvedValue([]) },
}));

describe("fetchGroupAdministrators", () => {
  beforeEach(() => {
    vi.mocked(apiClient.get).mockClear();
  });

  it("sends a datetime-local value unchanged without a UTC suffix", async () => {
    await fetchGroupAdministrators("G-AZUL", "2026-11-24T10:30");

    expect(apiClient.get).toHaveBeenCalledWith(
      "/groups/{groupId}/administrators",
      {
        params: { groupId: "G-AZUL" },
        query: { at: "2026-11-24T10:30" },
      },
    );
  });
});

describe("countCurrentGroupAdministrators", () => {
  it("counts only active group administrators, independently of historical queries", () => {
    expect(countCurrentGroupAdministrators([
      { groupRole: "GROUP_ADMIN", status: "ACTIVE" },
      { groupRole: "GROUP_ADMIN", status: "SUSPENDED" },
      { groupRole: "MEMBER", status: "ACTIVE" },
    ])).toBe(1);
  });
});
