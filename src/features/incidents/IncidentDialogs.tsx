"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MorphingDialog } from "@/features/workspace/morphing-dialog";
import { formatIncidentDateTime } from "./date-format";
import type { Incident, IncidentType } from "./api";
import type { User } from "@/lib/bff/group-store";

interface CreateIncidentDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: {
    type: IncidentType;
    description: string;
    occurredAt: string;
    responsibleUserId: string;
  }) => Promise<void>;
  isSubmitting: boolean;
  users: User[];
  isLoadingUsers: boolean;
  usersError: string | null;
}

export function CreateIncidentDialog({
  open,
  onClose,
  onSubmit,
  isSubmitting,
  users,
  isLoadingUsers,
  usersError,
}: CreateIncidentDialogProps) {
  const [type, setType] = useState<IncidentType>("CONDUCT");
  const [description, setDescription] = useState("");
  const [occurredAt, setOccurredAt] = useState(new Date().toISOString().slice(0, 16));
  const [responsibleUserId, setResponsibleUserId] = useState("");
  const [error, setError] = useState("");

  const incidentTypes: { value: IncidentType; label: string }[] = [
    { value: "DELAY", label: "Retraso" },
    { value: "CONDUCT", label: "Conducta" },
    { value: "DAMAGE", label: "Daño" },
    { value: "LOSS", label: "Pérdida" },
    { value: "NOAUT", label: "Acceso no autorizado" },
  ];

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");

    if (!description.trim()) {
      setError("La descripción es obligatoria");
      return;
    }
    if (!responsibleUserId) {
      setError("Selecciona a la persona responsable");
      return;
    }

    try {
      await onSubmit({
        type,
        description: description.trim(),
        occurredAt: new Date(occurredAt).toISOString(),
        responsibleUserId,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No fue posible crear el incidente");
    }
  }

  return (
    <MorphingDialog open={open} onOpenChange={onClose} title="Registrar hecho" description="Crea un nuevo incidente en estado de revisión.">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="incident-type" className="block text-sm font-medium text-cud-text mb-1">Tipo de hecho</label>
          <select
            id="incident-type"
            value={type}
            onChange={(e) => setType(e.target.value as IncidentType)}
            className="mt-1 min-h-11 w-full rounded-md border border-cud-border bg-cud-surface px-3 py-2 text-sm text-cud-text focus:border-cud-brand focus:outline-none focus:ring-1 focus:ring-cud-brand"
            required
          >
            {incidentTypes.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <Input
          label="Descripción"
          placeholder="Describe lo ocurrido con detalle"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          as="textarea"
          rows={3}
        />

        {isLoadingUsers ? (
          <p className="text-sm text-cud-text-muted" role="status">Cargando personas activas…</p>
        ) : usersError ? (
          <p className="text-sm text-cud-danger" role="alert">{usersError}</p>
        ) : users.length > 0 ? (
          <Input
            label="Persona responsable"
            as="select"
            value={responsibleUserId}
            onChange={(event) => setResponsibleUserId(event.target.value)}
            required
          >
            <option value="" disabled>Selecciona una persona</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.firstName} {user.lastName} · {user.documentNumber}
              </option>
            ))}
          </Input>
        ) : (
          <p className="text-sm text-cud-text-muted" role="status">No hay personas activas disponibles para asignar.</p>
        )}

        <div>
          <label htmlFor="incident-occurred-at" className="block text-sm font-medium text-cud-text mb-1">Fecha y hora</label>
          <input
            id="incident-occurred-at"
            type="datetime-local"
            value={occurredAt}
            onChange={(e) => setOccurredAt(e.target.value)}
            className="mt-1 min-h-11 w-full rounded-md border border-cud-border bg-cud-surface px-3 py-2 text-sm text-cud-text focus:border-cud-brand focus:outline-none focus:ring-1 focus:ring-cud-brand"
            required
          />
        </div>

        {error && (
          <p className="text-sm text-cud-danger" role="alert">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" className="w-full sm:w-auto" type="button" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" className="w-full sm:w-auto" disabled={isSubmitting || isLoadingUsers || Boolean(usersError) || users.length === 0}>
            {isSubmitting ? "Creando…" : "Crear incidente"}
          </Button>
        </div>
      </form>
    </MorphingDialog>
  );
}

interface IncidentDetailDialogProps {
  incident: Incident | null;
  open: boolean;
  onClose: () => void;
  onActivate?: (incident: Incident) => void;
  onSettle?: (incident: Incident) => void;
  onAnnul?: (incident: Incident) => void;
  canManage: boolean;
}

export function IncidentDetailDialog({ incident, open, onClose, onActivate, onSettle, onAnnul, canManage }: IncidentDetailDialogProps) {
  if (!incident) return null;

  const statusTone = getStatusTone(incident.status);
  const canActivate = canManage && incident.status === "UNDER_REVIEW";
  const canSettleOrAnnul = canManage && incident.status === "ACTIVE";

  return (
    <MorphingDialog
      open={open}
      onOpenChange={onClose}
      title={incident.id}
      description={incident.description}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">Tipo</p>
            <p className="text-cud-text">{getIncidentTypeLabel(incident.type)}</p>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">Responsable</p>
            <p className="text-cud-text">{incident.responsibleUserId}</p>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">Base de responsabilidad</p>
            <p className="text-cud-text capitalize">{incident.responsibilityBasis.toLowerCase()}</p>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">Estado</p>
            <StatusBadge tone={statusTone}>{getIncidentStatusLabel(incident.status)}</StatusBadge>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">Fecha del hecho</p>
            <p className="text-cud-text">{formatIncidentDateTime(incident.occurredAt)}</p>
          </div>
          {incident.sanctionEndsAt && (
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">Sanción hasta</p>
              <p className="text-cud-text">{formatIncidentDateTime(incident.sanctionEndsAt)}</p>
            </div>
          )}
          {incident.relatedLoanId && (
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">Préstamo relacionado</p>
              <p className="text-cud-text font-mono text-xs">{incident.relatedLoanId}</p>
            </div>
          )}
          {incident.relatedInvitationId && (
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">Invitación relacionada</p>
              <p className="text-cud-text font-mono text-xs">{incident.relatedInvitationId}</p>
            </div>
          )}
          {incident.objectId && (
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">Objeto</p>
              <p className="text-cud-text font-mono text-xs">{incident.objectId}</p>
            </div>
          )}
          {incident.spaceId && (
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">Espacio</p>
              <p className="text-cud-text font-mono text-xs">{incident.spaceId}</p>
            </div>
          )}
        </div>

        <div className="border-t border-cud-border pt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" className="w-full sm:w-auto" onClick={onClose}>
            Cerrar
          </Button>
          {canActivate && onActivate && (
            <Button variant="primary" className="w-full sm:w-auto" onClick={() => onActivate(incident)}>
              Activar amonestación
            </Button>
          )}
          {canSettleOrAnnul && onSettle && (
            <Button variant="secondary" className="w-full sm:w-auto" onClick={() => onSettle(incident)}>
              Saldar
            </Button>
          )}
          {canSettleOrAnnul && onAnnul && (
            <Button variant="ghost" className="w-full sm:w-auto text-cud-danger" onClick={() => onAnnul(incident)}>
              Anular
            </Button>
          )}
        </div>
      </div>
    </MorphingDialog>
  );
}

interface ActivateIncidentDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: { sanctionEndsAt: string | null; notes: string }) => Promise<void>;
  isSubmitting: boolean;
}

export function ActivateIncidentDialog({ open, onClose, onSubmit, isSubmitting }: ActivateIncidentDialogProps) {
  const [sanctionEndsAt, setSanctionEndsAt] = useState("");
  const [notes, setNotes] = useState("");
  const [indefinite, setIndefinite] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");

    if (!notes.trim()) {
      setError("Las notas son obligatorias");
      return;
    }

    if (!indefinite && !sanctionEndsAt) {
      setError("Debes indicar una fecha de fin o marcar como indefinida");
      return;
    }

    if (!indefinite) {
      const endDate = new Date(sanctionEndsAt);
      if (endDate <= new Date()) {
        setError("La fecha de fin debe ser futura");
        return;
      }
    }

    try {
      await onSubmit({
        sanctionEndsAt: indefinite ? null : new Date(sanctionEndsAt).toISOString(),
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No fue posible activar la amonestación");
    }
  }

  return (
    <MorphingDialog open={open} onOpenChange={onClose} title="Activar amonestación" description="Define la vigencia y registra las notas de la activación.">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={indefinite}
              onChange={(e) => setIndefinite(e.target.checked)}
              className="size-5 shrink-0 rounded border-cud-border text-cud-brand focus:ring-cud-brand"
            />
            <span className="text-sm text-cud-text">Sanción indefinida (sin fecha de fin)</span>
          </label>
        </div>

        {!indefinite && (
          <div>
            <label htmlFor="sanction-ends-at" className="block text-sm font-medium text-cud-text mb-1">Fecha de fin de la sanción</label>
            <input
              id="sanction-ends-at"
              type="datetime-local"
              value={sanctionEndsAt}
              onChange={(e) => setSanctionEndsAt(e.target.value)}
              min={new Date().toISOString().slice(0, 16)}
              className="mt-1 min-h-11 w-full rounded-md border border-cud-border bg-cud-surface px-3 py-2 text-sm text-cud-text focus:border-cud-brand focus:outline-none focus:ring-1 focus:ring-cud-brand"
              required
            />
            <p className="mt-1 text-xs text-cud-text-muted">La sanción bloqueará reservas, préstamos e invitaciones hasta esta fecha.</p>
          </div>
        )}

        <Input
          label="Notas de activación"
          placeholder="Fundamenta la decisión de activar la amonestación"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          required
          as="textarea"
          rows={3}
        />

        {error && (
          <p className="text-sm text-cud-danger" role="alert">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" className="w-full sm:w-auto" type="button" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" className="w-full sm:w-auto" disabled={isSubmitting}>
            {isSubmitting ? "Activando…" : "Activar"}
          </Button>
        </div>
      </form>
    </MorphingDialog>
  );
}

interface SettleOrAnnulDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (notes: string) => Promise<void>;
  isSubmitting: boolean;
  title: string;
  description: string;
  buttonLabel: string;
  variant?: "secondary" | "ghost";
}

export function SettleOrAnnulDialog({ open, onClose, onSubmit, isSubmitting, title, description, buttonLabel, variant = "secondary" }: SettleOrAnnulDialogProps) {
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");

    if (!notes.trim()) {
      setError("Las notas son obligatorias");
      return;
    }

    try {
      await onSubmit(notes.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : `No fue posible ${buttonLabel.toLowerCase()}`);
    }
  }

  return (
    <MorphingDialog open={open} onOpenChange={onClose} title={title} description={description}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Notas"
          placeholder="Registra el motivo y la verificación"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          required
          as="textarea"
          rows={3}
        />

        {error && (
          <p className="text-sm text-cud-danger" role="alert">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" className="w-full sm:w-auto" type="button" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" variant={variant} className="w-full sm:w-auto" disabled={isSubmitting}>
            {isSubmitting ? `${buttonLabel}…` : buttonLabel}
          </Button>
        </div>
      </form>
    </MorphingDialog>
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

function StatusBadge({ tone, children }: { tone: "success" | "warning" | "danger" | "info"; children: React.ReactNode }) {
  const toneClasses = {
    success: "bg-cud-success/15 text-cud-success border-cud-success/30",
    warning: "bg-cud-warning/15 text-cud-warning border-cud-warning/30",
    danger: "bg-cud-danger/15 text-cud-danger border-cud-danger/30",
    info: "bg-cud-info/15 text-cud-info border-cud-info/30",
  };

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-medium ${toneClasses[tone]}`}>
      {children}
    </span>
  );
}