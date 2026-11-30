"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { toAuthErrorView, type AuthErrorView } from "@/features/auth/errors";
import type { Group, Membership, User } from "@/lib/bff/group-store";

export interface GroupDirectory {
  users: User[];
  groups: Group[];
  membershipsByGroup: Record<string, Membership[]>;
  isLoading: boolean;
  error: AuthErrorView | null;
  reload: () => void;
}

export function useGroupDirectory(enabled = true): GroupDirectory {
  const [attempt, setAttempt] = useState(0);
  const [users, setUsers] = useState<User[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [membershipsByGroup, setMembershipsByGroup] = useState<Record<string, Membership[]>>({});
  const [isLoading, setIsLoading] = useState(enabled);
  const [error, setError] = useState<AuthErrorView | null>(null);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let active = true;

    async function load(): Promise<void> {
      setIsLoading(true);
      setError(null);
      try {
        const [userPage, groupPage] = await Promise.all([
          apiClient.get("/users", { query: { page: 1, pageSize: 100 }, signal: controller.signal }),
          apiClient.get("/groups", { query: { includeInactive: true, page: 1, pageSize: 100 }, signal: controller.signal }),
        ]);
        const membershipEntries = await Promise.all(
          groupPage.items.map(async (group) => {
            const memberships = await apiClient.get("/groups/{groupId}/memberships", {
              params: { groupId: group.id },
              query: {},
              signal: controller.signal,
            });
            return [group.id, memberships.items] as const;
          }),
        );
        if (!active) return;
        setUsers(userPage.items);
        setGroups(groupPage.items);
        setMembershipsByGroup(Object.fromEntries(membershipEntries));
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
  }, [attempt, enabled]);

  return {
    users: enabled ? users : [],
    groups: enabled ? groups : [],
    membershipsByGroup: enabled ? membershipsByGroup : {},
    isLoading: enabled ? isLoading : false,
    error: enabled ? error : null,
    reload,
  };
}
