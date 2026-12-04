"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, LoadingState } from "@/components/shared/state-views";
import { ServerErrorAlert } from "@/features/auth/components/server-error-alert";
import { toAuthErrorView, type AuthErrorView } from "@/features/auth/errors";
import { apiClient } from "@/lib/api/client";
import { getGroupUtilization, type GroupUtilizationReport } from "@/lib/api/bd-requirements";
import type { components } from "@/lib/api/schema";
import { WorkspaceMetricCard } from "./metric-card";
import { useWorkspaceSession } from "./workspace-session-provider";
import { filterPresenceByWindow } from "./report-filters";
import { SqlBlock } from "./sql-block";

type ReportKind = "guests" | "conflicts" | "presence" | "external" | "utilization";
type ReportResult =
  | { kind: "guests"; data: components["schemas"]["GuestEntriesReportResponse"] }
  | { kind: "conflicts"; data: components["schemas"]["ReservationConflictsReportResponse"] }
  | { kind: "presence"; data: components["schemas"]["PresenceReportResponse"] }
  | { kind: "external"; data: components["schemas"]["ExternalLoansReportResponse"] }
  | { kind: "utilization"; data: GroupUtilizationReport };

const REPORT_LABELS: Record<ReportKind, string> = {
  guests: "Ingresos de invitados",
  conflicts: "Conflictos de reservas",
  presence: "Presencia en una ventana",
  external: "Préstamos externos",
  utilization: "Utilización por grupo (GROUP BY/HAVING)",
};

const UTILIZATION_SQL = `SELECT gt.id_grupo, gt.nombre,
       COUNT(e.id_elemento) AS total_elementos,
       COUNT(p.id_prestamo)  AS prestados,
       ROUND(COUNT(p.id_prestamo)::DECIMAL
             / COUNT(e.id_elemento)::DECIMAL * 100, 2) AS porcentaje
FROM "GrupoTrabajo" gt
LEFT JOIN "Elemento" e  ON e.id_grupo_trabajo = gt.id_grupo
LEFT JOIN "Prestamo" p  ON p.id_elemento = e.id_elemento
     AND p.id_estado_prestamo = 'EP02' AND p.devolucion_real IS NULL
WHERE gt.estado_activo = TRUE
GROUP BY gt.id_grupo, gt.nombre
HAVING COUNT(e.id_elemento) > 0
ORDER BY porcentaje DESC`;

function toIso(value: string): string {
  return new Date(value).toISOString();
}

function formatDate(value: string | null): string {
  if (!value) return "Presente";
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "short", timeStyle: "short", hourCycle: "h23" }).format(new Date(value));
}

export function ReportsPage() {
  const { session } = useWorkspaceSession();
  const isGlobalAdmin = session.user.globalRole === "GLOBAL_ADMIN";
  const isSupervisor = session.user.globalRole === "SUPERVISOR";
  const isPresenceStaff = isGlobalAdmin || isSupervisor || session.user.globalRole === "RECEPTIONIST";
  const isStaff = isGlobalAdmin || isSupervisor || session.user.globalRole === "AUDITOR";
  const [kind, setKind] = useState<ReportKind>("guests");
  const [hostId, setHostId] = useState(session.user.id);
  const [spaceId, setSpaceId] = useState("ESP01");
  const [groupId, setGroupId] = useState(session.user.primaryGroupId);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [result, setResult] = useState<ReportResult | null>(null);
  const [error, setError] = useState<AuthErrorView | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const availableKinds: ReportKind[] = [
    "guests",
    "external",
    ...(isGlobalAdmin || isSupervisor ? (["conflicts", "utilization"] as const) : []),
    ...(isPresenceStaff ? (["presence"] as const) : []),
  ];

  async function submitReport(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setResult(null);
    if (kind === "utilization") {
      setIsLoading(true);
      try {
        const data = await getGroupUtilization();
        setResult({ kind, data });
      } catch (caught) {
        setError(toAuthErrorView(caught));
      } finally {
        setIsLoading(false);
      }
      return;
    }
    if (kind !== "external" && (!from || !to)) {
      setError({ title: "Completa el intervalo", description: "Selecciona fecha de inicio y fecha final.", code: "VALIDATION_ERROR" });
      return;
    }
    if (kind !== "external" && new Date(from) >= new Date(to)) {
      setError({ title: "Intervalo inválido", description: "La fecha final debe ser posterior al inicio.", code: "VALIDATION_ERROR" });
      return;
    }
    setIsLoading(true);
    try {
      if (kind === "guests") {
        const data = await apiClient.get("/reports/guest-entries", {
          query: { hostId, from: toIso(from), to: toIso(to) },
        });
        setResult({ kind, data });
      } else if (kind === "conflicts") {
        const data = await apiClient.get("/reports/reservation-conflicts", {
          query: { spaceId, from: toIso(from), to: toIso(to) },
        });
        setResult({ kind, data });
      } else if (kind === "presence") {
        const fromIso = toIso(from);
        const toIsoValue = toIso(to);
        const data = await apiClient.get("/reports/presence", {
          query: { from: fromIso, to: toIsoValue },
        });
        setResult({
          kind,
          data: {
            ...data,
            items: filterPresenceByWindow(data.items, fromIso, toIsoValue),
          },
        });
      } else {
        const data = await apiClient.get("/groups/{groupId}/reports/external-loans", {
          params: { groupId },
        });
        setResult({ kind, data });
      }
    } catch (caught) {
      setError(toAuthErrorView(caught));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">CONTROL Y ANÁLISIS</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cud-text sm:text-4xl">Reportes operativos</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">
          Consultas construidas con accesos, reservas, inventario y préstamos registrados. Sin archivos estáticos ni cifras de muestra.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo de reporte">
        {availableKinds.map((item) => (
          <Button
            key={item}
            type="button"
            variant={kind === item ? "primary" : "secondary"}
            aria-pressed={kind === item}
            onClick={() => {
              setKind(item);
              setResult(null);
              setError(null);
            }}
          >
            {REPORT_LABELS[item]}
          </Button>
        ))}
      </div>

      <section className="cud-card p-4 sm:p-6" aria-labelledby="report-filters">
        <h2 id="report-filters" className="text-base font-semibold text-cud-text">Parámetros de consulta</h2>
        <form className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" onSubmit={submitReport}>
          {kind === "guests" ? (
            <Input label="ID del anfitrión" value={hostId} onChange={(event) => setHostId(event.target.value)} readOnly={!isStaff} required />
          ) : null}
          {kind === "conflicts" ? (
            <Input label="ID del espacio" value={spaceId} onChange={(event) => setSpaceId(event.target.value)} required />
          ) : null}
          {kind === "external" ? (
            <Input label="ID del grupo" value={groupId} onChange={(event) => setGroupId(event.target.value)} readOnly={!isGlobalAdmin} required />
          ) : null}
          {kind !== "external" && kind !== "utilization" ? (
            <>
              <Input label="Desde" type="datetime-local" value={from} onChange={(event) => setFrom(event.target.value)} required />
              <Input label="Hasta" type="datetime-local" value={to} onChange={(event) => setTo(event.target.value)} required />
            </>
          ) : null}
          <div className="flex items-end sm:col-span-2 xl:col-span-1">
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? "Consultando..." : "Generar reporte"}
            </Button>
          </div>
        </form>
      </section>

      {error ? <ServerErrorAlert error={error} /> : null}
      {isLoading ? <LoadingState title="Calculando reporte" /> : null}
      {!isLoading && result?.kind === "guests" ? (
        <section aria-label="Resultado de ingresos" className="grid gap-3 sm:grid-cols-3">
          <WorkspaceMetricCard label="Anfitrión" value={result.data.hostId} />
          <WorkspaceMetricCard label="Invitados únicos" value={result.data.uniqueGuests} />
          <WorkspaceMetricCard label="Ingresos totales" value={result.data.totalEntries} />
        </section>
      ) : null}
      {!isLoading && result?.kind === "external" ? (
        <section aria-label="Resultado de préstamos externos" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <WorkspaceMetricCard label="Inventario" value={result.data.totalInventory} />
          <WorkspaceMetricCard label="Objetos en préstamo externo" value={result.data.externalLoanedObjects} />
          <WorkspaceMetricCard label="Porcentaje" value={`${result.data.percentage}%`} />
          <WorkspaceMetricCard label="Calculado" value={formatDate(result.data.calculatedAt)} />
        </section>
      ) : null}
      {!isLoading && result?.kind === "conflicts" ? (
        result.data.items.length === 0 ? (
          <EmptyState title="Sin conflictos" description="No hay solapamientos de reservas en el espacio y periodo consultados." />
        ) : (
          <div className="cud-card overflow-x-auto p-4 sm:p-6">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead><tr className="border-b border-cud-border font-mono text-[10px] uppercase text-cud-text-muted"><th className="px-2 py-3">Reservas</th><th className="px-2 py-3">Inicio del solape</th><th className="px-2 py-3">Fin del solape</th></tr></thead>
              <tbody>{result.data.items.map((item) => <tr key={`${item.firstReservationId}-${item.secondReservationId}`} className="border-b border-cud-border/70 last:border-0"><td className="px-2 py-4 font-mono text-xs">{item.firstReservationId} · {item.secondReservationId}</td><td className="px-2 py-4">{formatDate(item.overlapStartsAt)}</td><td className="px-2 py-4">{formatDate(item.overlapEndsAt)}</td></tr>)}</tbody>
            </table>
          </div>
        )
      ) : null}
      {!isLoading && result?.kind === "presence" ? (
        <div className="space-y-3">
          <p className="text-sm text-cud-text-muted">La respuesta se ajusta al intervalo solicitado, calculado en cliente.</p>
          {result.data.items.length === 0 ? (
            <EmptyState title="Sin presencia registrada" description="No hubo personas presentes durante la ventana indicada." />
          ) : (
            <div className="cud-card overflow-x-auto p-4 sm:p-6">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead><tr className="border-b border-cud-border font-mono text-[10px] uppercase text-cud-text-muted"><th className="px-2 py-3">Persona</th><th className="px-2 py-3">Tipo</th><th className="px-2 py-3">Entrada</th><th className="px-2 py-3">Salida</th><th className="px-2 py-3">Anfitrión</th></tr></thead>
                <tbody>{result.data.items.map((item) => <tr key={`${item.subjectId}-${item.entryAt}`} className="border-b border-cud-border/70 last:border-0"><th scope="row" className="px-2 py-4"><span className="block font-medium">{item.displayName}</span><span className="font-mono text-xs text-cud-text-muted">{item.subjectId}</span></th><td className="px-2 py-4 font-mono text-xs">{item.subjectType}</td><td className="px-2 py-4">{formatDate(item.entryAt)}</td><td className="px-2 py-4">{formatDate(item.exitAt)}</td><td className="px-2 py-4 font-mono text-xs">{item.hostId}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
      {!isLoading && result?.kind === "utilization" ? (
        <div className="space-y-4">
          <SqlBlock
            title="Reporte con GROUP BY + HAVING (tasa con denominador visible)"
            sql={UTILIZATION_SQL}
            note="requisito 3"
          />
          <section aria-label="Totales del reporte" className="grid grid-cols-2 gap-3 xl:grid-cols-3">
            <WorkspaceMetricCard label="Inventario total" value={result.data.totalInventory} note="denominador" />
            <WorkspaceMetricCard label="Préstamos activos" value={result.data.totalActiveLoans} note="numerador" />
            <WorkspaceMetricCard
              label="Tasa global"
              value={`${result.data.overallPercentage}%`}
              note={`${result.data.totalActiveLoans} de ${result.data.totalInventory} elementos prestados`}
            />
          </section>
          <div className="cud-card overflow-x-auto p-4 sm:p-6">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-cud-border font-mono text-[10px] uppercase text-cud-text-muted">
                  <th className="px-2 py-3">Grupo</th><th className="px-2 py-3">Inventario</th><th className="px-2 py-3">Prestados</th><th className="px-2 py-3">Tasa</th>
                </tr>
              </thead>
              <tbody>
                {result.data.groups.map((group) => (
                  <tr key={group.groupId} className="border-b border-cud-border/70 last:border-0">
                    <th scope="row" className="px-2 py-4 font-medium">{group.name} <span className="font-mono text-[10px] text-cud-text-muted">{group.groupId}</span></th>
                    <td className="px-2 py-4 font-mono text-xs">{group.totalInventory}</td>
                    <td className="px-2 py-4 font-mono text-xs">{group.activeLoans}</td>
                    <td className="px-2 py-4 font-mono text-xs">{group.percentage}% <span className="text-cud-text-muted">({group.activeLoans} de {group.totalInventory})</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
