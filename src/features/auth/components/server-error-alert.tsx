"use client";

import { useEffect, useRef } from "react";
import { StatusBadge } from "@/components/shared/status-badge";
import type { AuthErrorView } from "../errors";

export function ServerErrorAlert({ error }: Readonly<{ error: AuthErrorView }>) {
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    alertRef.current?.focus();
  }, [error]);

  return (
    <div
      ref={alertRef}
      tabIndex={-1}
      role="alert"
      className="flex flex-col gap-2 rounded-[6px] border border-cud-danger bg-cud-danger-bg p-4 focus:outline-2 focus:outline-cud-focus focus:outline-offset-2"
    >
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone="danger" label="Error" />
        <span className="font-mono text-xs text-cud-text">{error.code}</span>
      </div>
      <p className="text-sm font-semibold text-cud-danger">{error.title}</p>
      <p className="text-sm text-cud-text">{error.description}</p>
      {error.requestId ? (
        <p className="font-mono text-xs text-cud-text">
          Solicitud: {error.requestId}
        </p>
      ) : null}
    </div>
  );
}
