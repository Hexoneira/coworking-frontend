"use client";

import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatIncidentDate, formatIncidentDateTime } from "./date-format";
import type { Incident } from "./api";

interface IncidentTableProps {
  incidents: Incident[];
  onViewDetail: (incident: Incident) => void;
  onActivate?: (incident: Incident) => void;
  onSettle?: (incident: Incident) => void;
  onAnnul?: (incident: Incident) => void;
  canManage: boolean;
  isLoading?: boolean;
}

export function IncidentTable({
  incidents,
  onViewDetail,
  onActivate,
  onSettle,
  onAnnul,
  canManage,
  isLoading,
}: IncidentTableProps) {
  const sortedIncidents = useMemo(
    () =>
      [...incidents].sort(
        (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
      ),
    [incidents],
  );

  if (isLoading) {
    return (
      <div className="cud-card min-w-0 p-4 sm:p-6">
        <div className="space-y-3" aria-busy="true" aria-label="Cargando incidentes">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="animate-pulse flex items-center gap-4 border-b border-cud-border py-3">
              <div className="w-8 h-4 bg-cud-surface-muted rounded" />
              <div className="flex-1 h-4 bg-cud-surface-muted rounded" />
              <div className="w-24 h-4 bg-cud-surface-muted rounded" />
              <div className="w-20 h-4 bg-cud-surface-muted rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (sortedIncidents.length === 0) {
    return (
      <div className="cud-card min-w-0 p-4 sm:p-6">
        <p className="text-center text-cud-text-muted py-8">No hay incidentes que mostrar</p>
      </div>
    );
  }

  return (
    <div className="cud-card min-w-0 p-4 sm:p-6">
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-cud-border font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">
              <th scope="col" className="px-2 py-3 font-medium">ID</th>
              <th scope="col" className="px-2 py-3 font-medium">Tipo</th>
              <th scope="col" className="px-2 py-3 font-medium">Responsable</th>
              <th scope="col" className="px-2 py-3 font-medium">Fecha</th>
              <th scope="col" className="px-2 py-3 font-medium">Estado</th>
              <th scope="col" className="px-2 py-3 text-right font-medium">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {sortedIncidents.map((incident) => (
              <IncidentRow
                key={incident.id}
                incident={incident}
                onViewDetail={onViewDetail}
                onActivate={onActivate}
                onSettle={onSettle}
                onAnnul={onAnnul}
                canManage={canManage}
              />
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-cud-border md:hidden" role="list">
        {sortedIncidents.map((incident) => (
          <IncidentCard
            key={incident.id}
            incident={incident}
            onViewDetail={onViewDetail}
            onActivate={onActivate}
            onSettle={onSettle}
            onAnnul={onAnnul}
            canManage={canManage}
          />
        ))}
      </ul>
    </div>
  );
}

interface IncidentRowProps {
  incident: Incident;
  onViewDetail: (incident: Incident) => void;
  onActivate?: (incident: Incident) => void;
  onSettle?: (incident: Incident) => void;
  onAnnul?: (incident: Incident) => void;
  canManage: boolean;
}

function IncidentRow({
  incident,
  onViewDetail,
  onActivate,
  onSettle,
  onAnnul,
  canManage,
}: IncidentRowProps) {
  const statusTone = getStatusTone(incident.status);
  const canActivate = canManage && incident.status === "UNDER_REVIEW";
  const canSettleOrAnnul = canManage && incident.status === "ACTIVE";

  return (
    <tr className="border-b border-cud-border/50 hover:bg-cud-surface-muted/50 transition-colors">
      <td className="px-2 py-3 font-mono text-xs text-cud-text">{incident.id}</td>
      <td className="px-2 py-3 text-cud-text">{getIncidentTypeLabel(incident.type)}</td>
      <td className="px-2 py-3 text-cud-text">{incident.responsibleUserId}</td>
      <td className="px-2 py-3 text-cud-text-muted">
        {formatIncidentDateTime(incident.occurredAt)}
      </td>
      <td className="px-2 py-3">
        <StatusBadge tone={statusTone}>{getIncidentStatusLabel(incident.status)}</StatusBadge>
      </td>
      <td className="px-2 py-3 text-right">
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onViewDetail(incident)}
            className="h-8 px-3 text-xs"
          >
            Ver
          </Button>
          {canActivate && onActivate && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => onActivate(incident)}
              className="h-8 px-3 text-xs"
            >
              Activar
            </Button>
          )}
          {canSettleOrAnnul && onSettle && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onSettle(incident)}
              className="h-8 px-3 text-xs"
            >
              Saldar
            </Button>
          )}
          {canSettleOrAnnul && onAnnul && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onAnnul(incident)}
              className="h-8 px-3 text-xs text-cud-danger"
            >
              Anular
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
}

interface IncidentCardProps {
  incident: Incident;
  onViewDetail: (incident: Incident) => void;
  onActivate?: (incident: Incident) => void;
  onSettle?: (incident: Incident) => void;
  onAnnul?: (incident: Incident) => void;
  canManage: boolean;
}

function IncidentCard({
  incident,
  onViewDetail,
  onActivate,
  onSettle,
  onAnnul,
  canManage,
}: IncidentCardProps) {
  const statusTone = getStatusTone(incident.status);
  const canActivate = canManage && incident.status === "UNDER_REVIEW";
  const canSettleOrAnnul = canManage && incident.status === "ACTIVE";

  return (
    <li className="py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs font-semibold text-cud-text">{incident.id}</span>
            <StatusBadge tone={statusTone}>{getIncidentStatusLabel(incident.status)}</StatusBadge>
            <span className="text-xs text-cud-text-muted">{getIncidentTypeLabel(incident.type)}</span>
          </div>
          <p className="mt-1 text-sm text-cud-text">{incident.description}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-cud-text-muted">
            <span>Responsable: {incident.responsibleUserId}</span>
            <span>
              {formatIncidentDateTime(incident.occurredAt)}
            </span>
            {incident.sanctionEndsAt && (
              <span className="text-cud-warning">Hasta: {formatIncidentDate(incident.sanctionEndsAt)}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onViewDetail(incident)}
            className="h-8 px-3 text-xs"
          >
            Ver
          </Button>
          {canActivate && onActivate && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => onActivate(incident)}
              className="h-8 px-3 text-xs"
            >
              Activar
            </Button>
          )}
          {canSettleOrAnnul && onSettle && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onSettle(incident)}
              className="h-8 px-3 text-xs"
            >
              Saldar
            </Button>
          )}
          {canSettleOrAnnul && onAnnul && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onAnnul(incident)}
              className="h-8 px-3 text-xs text-cud-danger"
            >
              Anular
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

function getStatusTone(status: Incident["status"]): "success" | "warning" | "danger" | "info" {
  switch (status) {
    case "ACTIVE":
      return "danger";
    case "SETTLED":
      return "success";
    case "ANNULLED":
      return "info";
    case "UNDER_REVIEW":
    default:
      return "warning";
  }
}

function getIncidentStatusLabel(status: Incident["status"]): string {
  switch (status) {
    case "UNDER_REVIEW":
      return "En revisión";
    case "ACTIVE":
      return "Activa";
    case "SETTLED":
      return "Saldada";
    case "ANNULLED":
      return "Anulada";
    default:
      return status;
  }
}

function getIncidentTypeLabel(type: Incident["type"]): string {
  switch (type) {
    case "DELAY":
      return "Retraso";
    case "CONDUCT":
      return "Conducta";
    case "DAMAGE":
      return "Daño";
    case "LOSS":
      return "Pérdida";
    case "NOAUT":
      return "Acceso no autorizado";
    default:
      return type;
  }
}