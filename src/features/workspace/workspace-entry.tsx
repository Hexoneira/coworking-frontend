"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getWorkspaceHomePath } from "./routing";
import { useWorkspaceSession } from "./workspace-session-provider";

export function WorkspaceEntry() {
  const { session } = useWorkspaceSession();
  const router = useRouter();

  useEffect(() => {
    router.replace(getWorkspaceHomePath(session));
  }, [router, session]);

  return (
    <main
      role="status"
      aria-live="polite"
      className="flex min-h-dvh items-center justify-center px-5 text-sm text-cud-text-muted"
    >
      Abriendo tu espacio…
    </main>
  );
}
