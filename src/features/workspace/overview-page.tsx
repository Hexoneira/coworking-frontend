"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
import { toAuthErrorView, type AuthErrorView } from "@/features/auth/errors";
import { apiClient } from "@/lib/api/client";
import { getHealthReady } from "@/lib/api/bd-requirements";
import type { components } from "@/lib/api/schema";
import { WorkspaceMetricCard } from "./metric-card";
import { useWorkspaceSession } from "./workspace-session-provider";
import { getWorkspaceEnumLabel } from "./enum-label";

interface HealthState {
  database: "up" | "down";
  sessionStore: "up" | "down";
}

interface OverviewData {
  objects: components["schemas"]["Object"][];
  loans: components["schemas"]["Loan"][];
  reservations: components["schemas"]["Reservation"][];
  incidents: components["schemas"]["Incident"][];
  occupancy: components["schemas"]["CurrentOccupancy"] | null;
}

export function OverviewPage() {
  const { session } = useWorkspaceSession();
  const isGlobalAdmin = session.user.globalRole === "GLOBAL_ADMIN";
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState<AuthErrorView | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [health, setHealth] = useState<HealthState | null>(null);
  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    getHealthReady()
      .then((result) => {
        if (active) {
          setHealth({
            database: result.checks.database?.status === "up" ? "up" : "down",
            sessionStore: result.checks.sessionStore?.status === "up" ? "up" : "down",
          });
        }
      })
      .catch(() => {
        if (active) setHealth({ database: "down", sessionStore: "down" });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load(): Promise<void> {
      setIsLoading(true);
      setError(null);
      try {
        const signal = controller.signal;
        const [objects, loans, reservations, incidents, occupancy] = await Promise.all([
          apiClient.get("/objects", { query: { page: 1, pageSize: 100 }, signal }),
          apiClient.get("/loans", { query: { page: 1, pageSize: 100, open: true }, signal }),
          apiClient.get("/reservations", { query: { page: 1, pageSize: 100, status: "PENDING" }, signal }),
          isGlobalAdmin
            ? apiClient.get("/incidents", { query: { page: 1, pageSize: 100, active: true }, signal })
            : Promise.resolve(null),
          isGlobalAdmin ? apiClient.get("/access-events/current", { signal }) : Promise.resolve(null),
        ]);
        if (!active) return;
        setData({
          objects: objects.items,
          loans: loans.items,
          reservations: reservations.items,
          incidents: incidents?.items ?? [],
          occupancy,
        });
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
  }, [attempt, isGlobalAdmin]);

  if (isLoading) return <LoadingState title="Consultando el estado operativo" />;
  if (error) return <ErrorState title={error.title} description={error.description} code={error.code} onRetry={reload} />;
  if (!data) return null;

  const available = data.objects.filter((object) => object.status === "AVAILABLE").length;
  const activity = [
    ...data.loans.map((loan) => ({
      id: loan.id,
      href: "/prestamos",
      title: `Préstamo · ${loan.objectName}`,
      detail: `${loan.borrowerId} · vence ${new Intl.DateTimeFormat("es-CO", { dateStyle: "medium" }).format(new Date(loan.dueAt))}`,
      status: loan.status,
      date: loan.startedAt,
    })),
    ...data.reservations.map((reservation) => ({
      id: reservation.id,
      href: "/solicitudes",
      title: `Reserva · ${reservation.spaceId}`,
      detail: `${reservation.requesterId} · ${new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", hourCycle: "h23" }).format(new Date(reservation.startsAt))}`,
      status: reservation.status,
      date: reservation.startsAt,
    })),
  ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 8);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">TERCER PISO · ESTADO OPERATIVO</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cud-text sm:text-4xl">Resumen del piso</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">
            Inventario, comunidad y operación calculados con los registros actuales del servicio.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link href="/solicitudes" className="cud-button cud-button--secondary">Nueva reserva</Link>
          <Link href="/prestamos" className="cud-button cud-button--primary">Nuevo préstamo</Link>
        </div>
      </div>

      <section aria-label="Indicadores principales" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <WorkspaceMetricCard label="Recursos registrados" value={data.objects.length} note={`${available} disponibles`} />
        <WorkspaceMetricCard label="Préstamos abiertos" value={data.loans.length} />
        <WorkspaceMetricCard label="Reservas pendientes" value={data.reservations.length} />
        {data.occupancy ? (
          <WorkspaceMetricCard label="Personas presentes" value={data.occupancy.totalMembers + data.occupancy.totalGuests} note={`${data.occupancy.totalGuests} invitados`} />
        ) : (
          <WorkspaceMetricCard label="Miembros con actividad" value={new Set(data.loans.map((loan) => loan.borrowerId)).size} />
        )}
      </section>

      {isGlobalAdmin ? (
        <section aria-label="Convivencia" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <WorkspaceMetricCard label="Amonestaciones activas" value={data.incidents.length} />
        </section>
      ) : null}

      <section className="cud-card flex flex-wrap items-center gap-3 p-4 sm:p-5" aria-label="Estado de la base de datos">
        <StatusBadge tone={health?.database === "up" ? "success" : "danger"} label={health?.database === "up" ? "Base de datos: conectada" : "Base de datos: no disponible"} />
        <StatusBadge tone={health?.sessionStore === "up" ? "success" : "danger"} label={health?.sessionStore === "up" ? "Sesiones: operativas" : "Sesiones: no disponibles"} />
        {health?.database === "down" ? (
          <p className="text-xs text-cud-text-muted">La base de datos no responde: la app sigue arriba pero las consultas fallarán hasta que se recupere.</p>
        ) : null}
      </section>

      <section className="cud-card min-w-0 p-4 sm:p-6" aria-labelledby="recent-activity">
        <div className="mb-5">
          <h2 id="recent-activity" className="text-base font-semibold text-cud-text">Actividad reciente</h2>
          <p className="mt-1 text-xs text-cud-text-muted">Préstamos abiertos y reservas que requieren revisión.</p>
        </div>
        {activity.length === 0 ? (
          <EmptyState title="Sin actividad pendiente" description="Cuando se registre un préstamo o una reserva, aparecerá aquí." />
        ) : (
          <ul className="divide-y divide-cud-border">
            {activity.map((item) => (
              <li key={item.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link href={item.href} className="inline-flex min-h-11 items-center rounded-sm font-medium text-cud-text underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cud-focus">{item.title}</Link>
                  <p className="mt-1 font-mono text-xs text-cud-text-muted">{item.id} · {item.detail}</p>
                </div>
                <StatusBadge tone={item.status === "PENDING" ? "warning" : "info"} label={getWorkspaceEnumLabel(item.status)} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
