"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { toAuthErrorView, type AuthErrorView } from "@/features/auth/errors";
import type { GroupAdministrator, Membership } from "@/lib/bff/group-store";

export interface GroupMemberships {
  memberships: Membership[];
  administrators: GroupAdministrator[];
  isLoading: boolean;
  error: AuthErrorView | null;
  reload: () => void;
}

export function useGroupMemberships(groupId?: string): GroupMemberships {
  const [attempt, setAttempt] = useState(0);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [administrators, setAdministrators] = useState<GroupAdministrator[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<AuthErrorView | null>(null);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (!groupId) return;

    const controller = new AbortController();
    let active = true;

    async function load(): Promise<void> {
      setIsLoading(true);
      setError(null);
      try {
        const [membershipPage, admins] = await Promise.all([
          apiClient.get("/groups/{groupId}/memberships", {
            params: { groupId: groupId as string },
            query: {},
            signal: controller.signal,
          }),
          apiClient.get("/groups/{groupId}/administrators", {
            params: { groupId: groupId as string },
            query: {},
            signal: controller.signal,
          }),
        ]);
        if (!active) return;
        setMemberships(membershipPage.items);
        setAdministrators(admins);
      } catch (caught) {
        if (active) setError(toAuthErrorView(caught));
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt, groupId]);

  return {
    memberships: groupId ? memberships : [],
    administrators: groupId ? administrators : [],
    isLoading,
    error,
    reload,
  };
}
