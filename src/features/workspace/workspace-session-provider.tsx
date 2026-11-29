"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { components } from "@/lib/api/schema";
import { apiClient } from "@/lib/api/client";
import { ErrorState } from "@/components/shared/state-views";
import { isWorkspaceAdministrator } from "./routing";

type SessionResponse = components["schemas"]["SessionResponse"];

interface WorkspaceSessionContextValue {
  session: SessionResponse;
}

const WorkspaceSessionContext =
  createContext<WorkspaceSessionContextValue | null>(null);

export function WorkspaceSessionProvider({
  children,
  adminOnly = false,
}: Readonly<{
  children: ReactNode;
  adminOnly?: boolean;
}>) {
  const router = useRouter();
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    apiClient
      .get("/auth/session", { signal: controller.signal })
      .then((response) => {
        if (!active) return;

        if (response.requiresPasswordChange) {
          router.replace("/cambiar-clave");
          return;
        }

        if (adminOnly && !isWorkspaceAdministrator(response)) {
          router.replace("/carnet");
          return;
        }

        setSession(response);
      })
      .catch((requestError: unknown) => {
        if (!active || controller.signal.aborted) return;

        if (
          requestError instanceof Error &&
          "status" in requestError &&
          requestError.status === 401
        ) {
          const returnUrl = `${window.location.pathname}${window.location.search}`;
          router.replace(`/login?returnUrl=${encodeURIComponent(returnUrl)}`);
          return;
        }

        setError(true);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [adminOnly, attempt, router]);

  const retry = useCallback(() => {
    setError(false);
    setAttempt((value) => value + 1);
  }, []);
  const contextValue = useMemo(
    () => (session ? { session } : null),
    [session],
  );

  if (error) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl items-center px-5 py-10">
        <ErrorState
          title="No se pudo validar tu sesión"
          description="Revisa tu conexión e inténtalo de nuevo. No mostramos datos hasta confirmar el acceso."
          onRetry={retry}
        />
      </main>
    );
  }

  if (!contextValue) {
    return (
      <main
        role="status"
        aria-live="polite"
        className="flex min-h-dvh items-center justify-center px-5 text-sm text-cud-text-muted"
      >
        Validando acceso…
      </main>
    );
  }

  return (
    <WorkspaceSessionContext.Provider value={contextValue}>
      {children}
    </WorkspaceSessionContext.Provider>
  );
}

export function useWorkspaceSession(): WorkspaceSessionContextValue {
  const value = useContext(WorkspaceSessionContext);
  if (!value) {
    throw new Error(
      "useWorkspaceSession debe utilizarse dentro de WorkspaceSessionProvider.",
    );
  }
  return value;
}
