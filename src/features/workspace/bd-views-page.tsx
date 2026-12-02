"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState } from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
import { ServerErrorAlert } from "@/features/auth/components/server-error-alert";
import { toAuthErrorView, type AuthErrorView } from "@/features/auth/errors";
import { getActiveIncidentsView, getActiveVisitsView, type ActiveIncidentsView, type ActiveVisitsView } from "@/lib/api/bd-requirements";
import { SqlBlock } from "./sql-block";

const VIEW_SQL = {
  visits: `SELECT * FROM "v_visita_en_curso"   -- vista del esquema, no tabla
ORDER BY fecha_creacion DESC`,
  incidents: `SELECT * FROM "v_incidencias_activas"   -- vista del esquema, no tabla
ORDER BY fecha_incidente DESC`,
};

function rowEntries(row: Record<string, unknown>): Array<[string, string]> {
  return Object.entries(row).map(([key, value]) => [key, value === null || value === undefined ? "NULL" : String(value)]);
}

export function BdViewsPage() {
  const [visits, setVisits] = useState<ActiveVisitsView | null>(null);
  const [incidents, setIncidents] = useState<ActiveIncidentsView | null>(null);
  const [error, setError] = useState<AuthErrorView | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const [attempt, setAttempt] = useState(0);
  const load = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadViews(): Promise<void> {
      setIsLoading(true);
      setError(null);
      try {
        const [v, i] = await Promise.all([getActiveVisitsView(), getActiveIncidentsView()]);
        if (!active) return;
        setVisits(v);
        setIncidents(i);
      } catch (caught) {
        if (active) setError(toAuthErrorView(caught));
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadViews();
    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt]);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">PROYECTO BD · REQUISITO 6</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cud-text sm:text-4xl">Pantallas sobre vistas</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">
            Estas pantallas leen exclusivamente de las vistas <span className="font-mono text-xs">v_visita_en_curso</span> y{" "}
            <span className="font-mono text-xs">v_incidencias_activas</span> definidas en el esquema, nunca de las tablas base.
          </p>
        </div>
        <Button variant="secondary" onClick={() => void load()} disabled={isLoading}>
          {isLoading ? "Consultando..." : "Recargar vistas"}
        </Button>
      </div>

      {error ? <ServerErrorAlert error={error} /> : null}
      {isLoading && !visits ? <LoadingState title="Leyendo vistas" /> : null}

      <section className="cud-card p-4 sm:p-6" aria-label="Visitas en curso">
        <header className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-cud-text">v_visita_en_curso</h2>
            <p className="mt-1 text-xs text-cud-text-muted">¿Quién está en el coworking ahora? (Visita + Externo/Usuario + Espacio)</p>
          </div>
          <StatusBadge tone={visits && visits.total > 0 ? "info" : "success"} label={`${visits?.total ?? 0} en curso`} />
        </header>
        <SqlBlock title="Consulta sobre la vista" sql={VIEW_SQL.visits} note="vista" />
        {visits && visits.activeVisits.length === 0 ? (
          <div className="mt-4"><EmptyState title="Sin visitas en curso" description="Nadie ha ingresado como invitado en este momento." /></div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-cud-border font-mono text-[10px] uppercase text-cud-text-muted">
                  <th className="px-2 py-3">Invitado</th><th className="px-2 py-3">Anfitrión</th><th className="px-2 py-3">Ingreso</th><th className="px-2 py-3">Salida</th><th className="px-2 py-3">Estado</th>
                </tr>
              </thead>
              <tbody>
                {visits?.activeVisits.map((row, index) => (
                  <tr key={String(row.id_invitacion ?? index)} className="border-b border-cud-border/70 last:border-0">
                    <td className="px-2 py-3"><span className="block text-sm font-medium">{String(row.invitado ?? "-")}</span><span className="font-mono text-[10px] text-cud-text-muted">{String(row.codigo_invitado ?? "")}</span></td>
                    <td className="px-2 py-3 text-xs">{String(row.anfitrion ?? "-")} <span className="font-mono text-[10px] text-cud-text-muted">({String(row.codigo_anfitrion ?? "")})</span></td>
                    <td className="px-2 py-3 font-mono text-xs">{String(row.fecha_hora_ingreso ?? "-")}</td>
                    <td className="px-2 py-3 font-mono text-xs">{row.fecha_hora_salida ? String(row.fecha_hora_salida) : "En curso"}</td>
                    <td className="px-2 py-3"><StatusBadge tone="info" label={String(row.estado ?? "-")} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="cud-card p-4 sm:p-6" aria-label="Incidencias activas">
        <header className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-cud-text">v_incidencias_activas</h2>
            <p className="mt-1 text-xs text-cud-text-muted">Incidencias abiertas que requieren seguimiento (Incidente + Usuario + GrupoTrabajo)</p>
          </div>
          <StatusBadge tone={incidents && incidents.total > 0 ? "warning" : "success"} label={`${incidents?.total ?? 0} activas`} />
        </header>
        <SqlBlock title="Consulta sobre la vista" sql={VIEW_SQL.incidents} note="vista" />
        {incidents && incidents.activeIncidents.length === 0 ? (
          <div className="mt-4"><EmptyState title="Sin incidencias activas" description="No hay incidencias abiertas en este momento." /></div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-cud-border font-mono text-[10px] uppercase text-cud-text-muted">
                  {incidents?.activeIncidents[0] ? Object.keys(incidents.activeIncidents[0]).map((key) => <th key={key} className="px-2 py-3">{key}</th>) : null}
                </tr>
              </thead>
              <tbody>
                {incidents?.activeIncidents.map((row, index) => (
                  <tr key={String(row.id_incidente ?? index)} className="border-b border-cud-border/70 last:border-0">
                    {rowEntries(row).map(([key, value]) => (
                      <td key={key} className="px-2 py-3 font-mono text-xs">{value}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
