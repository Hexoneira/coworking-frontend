"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IncidentTable } from "./IncidentTable";
import {
  CreateIncidentDialog,
  IncidentDetailDialog,
  ActivateIncidentDialog,
  SettleOrAnnulDialog,
} from "./IncidentDialogs";
import {
  listIncidents,
  listMyIncidents,
  createIncident,
  activateIncident,
  settleIncident,
  annulIncident,
  generateIdempotencyKey,
  type Incident,
} from "./api";
import { toAuthErrorView } from "@/features/auth/errors";
import { useWorkspaceSession } from "@/features/workspace/workspace-session-provider";
import { apiClient } from "@/lib/api/client";
import type { User } from "@/lib/bff/group-store";

export function ConvivenciaPage() {
  const { session } = useWorkspaceSession();
  const isGlobalAdmin = session.user.globalRole === "GLOBAL_ADMIN";
  const canViewAll = ["GLOBAL_ADMIN", "SUPERVISOR", "AUDITOR"].includes(session.user.globalRole);

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filters, setFilters] = useState({
    type: "",
    status: "",
    active: false,
    from: "",
    to: "",
    responsibleUserId: "",
  });
  const [query, setQuery] = useState("");

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [activateDialogOpen, setActivateDialogOpen] = useState(false);
  const [settleDialogOpen, setSettleDialogOpen] = useState(false);
  const [annulDialogOpen, setAnnulDialogOpen] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);

  const [isCreating, setIsCreating] = useState(false);
  const [isActivating, setIsActivating] = useState(false);
  const [isSettling, setIsSettling] = useState(false);
  const [isAnnuling, setIsAnnuling] = useState(false);
  const [responsibleUsers, setResponsibleUsers] = useState<User[]>([]);
  const [areResponsibleUsersLoading, setAreResponsibleUsersLoading] = useState(false);
  const [responsibleUsersError, setResponsibleUsersError] = useState<string | null>(null);

  useEffect(() => {
    if (!createDialogOpen || !isGlobalAdmin) return;
    const controller = new AbortController();
    let active = true;

    async function loadUsers(): Promise<void> {
      setAreResponsibleUsersLoading(true);
      setResponsibleUsersError(null);
      try {
        const page = await apiClient.get("/users", {
          query: { active: true, page: 1, pageSize: 100 },
          signal: controller.signal,
        });
        if (active) setResponsibleUsers(page.items);
      } catch (caught) {
        if (active) setResponsibleUsersError(toAuthErrorView(caught).description);
      } finally {
        if (active) setAreResponsibleUsersLoading(false);
      }
    }

    void loadUsers();
    return () => {
      active = false;
      controller.abort();
    };
  }, [createDialogOpen, isGlobalAdmin]);

  useEffect(() => {
    let active = true;

    async function load(): Promise<void> {
      setIsLoading(true);
      try {
        const params: Record<string, string | number | boolean | undefined> = {
          page: 1,
          pageSize: 50,
        };
        if (filters.type) params.type = filters.type;
        if (filters.status) params.status = filters.status;
        if (filters.active) params.active = true;
        if (filters.from) params.from = filters.from;
        if (filters.to) params.to = filters.to;
        if (filters.responsibleUserId) params.responsibleUserId = filters.responsibleUserId;

        const response = canViewAll
          ? await listIncidents(params)
          : await listMyIncidents({
              status: filters.status as Incident["status"] | undefined,
              active: filters.active || undefined,
              page: 1,
              pageSize: 50,
            });
        if (active) setIncidents(response.items);
      } catch (error) {
        console.error("Error loading incidents:", error);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [canViewAll, filters]);

  const filteredIncidents = incidents.filter((incident) => {
    if (!query.trim()) return true;
    const normalizedQuery = query.trim().toLowerCase();
    return (
      incident.id.toLowerCase().includes(normalizedQuery) ||
      incident.description.toLowerCase().includes(normalizedQuery) ||
      incident.responsibleUserId.toLowerCase().includes(normalizedQuery) ||
      incident.type.toLowerCase().includes(normalizedQuery)
    );
  });

  const handleCreateIncident = async (data: {
    type: Incident["type"];
    description: string;
    occurredAt: string;
    responsibleUserId: string;
  }) => {
    setIsCreating(true);
    try {
      const idempotencyKey = generateIdempotencyKey();
      const newIncident = await createIncident(data, idempotencyKey);
      setIncidents((prev) => [newIncident, ...prev]);
    } finally {
      setIsCreating(false);
    }
  };

  const handleViewDetail = (incident: Incident) => {
    setSelectedIncident(incident);
    setDetailDialogOpen(true);
  };

  const handleActivate = (incident: Incident) => {
    setSelectedIncident(incident);
    setDetailDialogOpen(false);
    setActivateDialogOpen(true);
  };

  const handleSettle = (incident: Incident) => {
    setSelectedIncident(incident);
    setDetailDialogOpen(false);
    setSettleDialogOpen(true);
  };

  const handleAnnul = (incident: Incident) => {
    setSelectedIncident(incident);
    setDetailDialogOpen(false);
    setAnnulDialogOpen(true);
  };

  const handleActivateSubmit = async (data: { sanctionEndsAt: string | null; notes: string }) => {
    if (!selectedIncident) return;
    setIsActivating(true);
    try {
      const idempotencyKey = generateIdempotencyKey();
      const updated = await activateIncident(selectedIncident.id, data, idempotencyKey);
      setIncidents((prev) => prev.map((i) => (i.id === selectedIncident.id ? updated : i)));
    } finally {
      setIsActivating(false);
    }
  };

  const handleSettleSubmit = async (notes: string) => {
    if (!selectedIncident) return;
    setIsSettling(true);
    try {
      const idempotencyKey = generateIdempotencyKey();
      const updated = await settleIncident(selectedIncident.id, { notes }, idempotencyKey);
      setIncidents((prev) => prev.map((i) => (i.id === selectedIncident.id ? updated : i)));
    } finally {
      setIsSettling(false);
    }
  };

  const handleAnnulSubmit = async (notes: string) => {
    if (!selectedIncident) return;
    setIsAnnuling(true);
    try {
      const idempotencyKey = generateIdempotencyKey();
      const updated = await annulIncident(selectedIncident.id, { notes }, idempotencyKey);
      setIncidents((prev) => prev.map((i) => (i.id === selectedIncident.id ? updated : i)));
    } finally {
      setIsAnnuling(false);
    }
  };

  const metrics = [
    { label: "En revisión", value: incidents.filter((i) => i.status === "UNDER_REVIEW").length.toString() },
    { label: "Activas", value: incidents.filter((i) => i.status === "ACTIVE").length.toString() },
    { label: "Saldadas", value: incidents.filter((i) => i.status === "SETTLED").length.toString() },
    { label: "Anuladas", value: incidents.filter((i) => i.status === "ANNULLED").length.toString() },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">
            GLUD · CONVIVENCIA
          </p>
          <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-tight text-cud-text sm:text-4xl">
            Registros de convivencia
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">
            Revisión humana, trazabilidad y derecho a responder. Las sanciones activas bloquean
            reservas, préstamos e invitaciones.
          </p>
        </div>
        {isGlobalAdmin && (
          <Button onClick={() => setCreateDialogOpen(true)} className="w-full shrink-0 sm:w-auto">
            <span aria-hidden="true">+</span>
            Registrar hecho
          </Button>
        )}
      </div>

      <section aria-label="Indicadores" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map((metric) => (
          <article key={metric.label} className="cud-card min-w-0 p-4 sm:p-5">
            <p className="text-xs text-cud-text-muted">{metric.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-cud-text">{metric.value}</p>
          </article>
        ))}
      </section>

      <section className="cud-card min-w-0 p-4 sm:p-6">
        <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-cud-text">Seguimiento de incidentes</h2>
            <p className="mt-1 text-xs leading-5 text-cud-text-muted">
              Filtra por tipo, estado, vigencia y responsable. Solo administradores globales pueden
              activar, saldar o anular.
            </p>
          </div>
          <div className="w-full sm:max-w-[320px]">
            <Input
              label="Buscar"
              placeholder="Buscar por ID, descripción, responsable o tipo"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </header>

        <div className="flex flex-wrap gap-3 mb-4 text-sm" role="group" aria-label="Filtros rápidos">
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={filters.active}
              onChange={(e) => setFilters((prev) => ({ ...prev, active: e.target.checked }))}
              className="size-5 shrink-0 rounded border-cud-border text-cud-brand focus:ring-cud-brand"
            />
            <span className="text-cud-text">Solo sanciones activas</span>
          </label>
          <select
            value={filters.type}
            onChange={(e) => setFilters((prev) => ({ ...prev, type: e.target.value }))}
            className="min-h-11 rounded-md border border-cud-border bg-cud-surface px-3 py-2 text-cud-text focus:border-cud-brand focus:outline-none focus:ring-1 focus:ring-cud-brand"
            aria-label="Filtrar por tipo"
          >
            <option value="">Todos los tipos</option>
            <option value="DELAY">Retraso</option>
            <option value="CONDUCT">Conducta</option>
            <option value="DAMAGE">Daño</option>
            <option value="LOSS">Pérdida</option>
            <option value="NOAUT">Acceso no autorizado</option>
          </select>
          <select
            value={filters.status}
            onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
            className="min-h-11 rounded-md border border-cud-border bg-cud-surface px-3 py-2 text-cud-text focus:border-cud-brand focus:outline-none focus:ring-1 focus:ring-cud-brand"
            aria-label="Filtrar por estado"
          >
            <option value="">Todos los estados</option>
            <option value="UNDER_REVIEW">En revisión</option>
            <option value="ACTIVE">Activa</option>
            <option value="SETTLED">Saldada</option>
            <option value="ANNULLED">Anulada</option>
          </select>
          <input
            type="date"
            value={filters.from}
            onChange={(e) => setFilters((prev) => ({ ...prev, from: e.target.value }))}
            className="min-h-11 rounded-md border border-cud-border bg-cud-surface px-3 py-2 text-cud-text focus:border-cud-brand focus:outline-none focus:ring-1 focus:ring-cud-brand"
            placeholder="Desde"
            aria-label="Fecha desde"
          />
          <input
            type="date"
            value={filters.to}
            onChange={(e) => setFilters((prev) => ({ ...prev, to: e.target.value }))}
            className="min-h-11 rounded-md border border-cud-border bg-cud-surface px-3 py-2 text-cud-text focus:border-cud-brand focus:outline-none focus:ring-1 focus:ring-cud-brand"
            placeholder="Hasta"
            aria-label="Fecha hasta"
          />
        </div>

        <IncidentTable
          incidents={filteredIncidents}
          onViewDetail={handleViewDetail}
          onActivate={isGlobalAdmin ? handleActivate : undefined}
          onSettle={isGlobalAdmin ? handleSettle : undefined}
          onAnnul={isGlobalAdmin ? handleAnnul : undefined}
          canManage={isGlobalAdmin}
          isLoading={isLoading}
        />
      </section>

      <CreateIncidentDialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        onSubmit={handleCreateIncident}
        isSubmitting={isCreating}
        users={responsibleUsers}
        isLoadingUsers={areResponsibleUsersLoading}
        usersError={responsibleUsersError}
      />

      <IncidentDetailDialog
        incident={selectedIncident}
        open={detailDialogOpen}
        onClose={() => {
          setDetailDialogOpen(false);
          setSelectedIncident(null);
        }}
        onActivate={handleActivate}
        onSettle={handleSettle}
        onAnnul={handleAnnul}
        canManage={isGlobalAdmin}
      />

      <ActivateIncidentDialog
        open={activateDialogOpen}
        onClose={() => setActivateDialogOpen(false)}
        onSubmit={handleActivateSubmit}
        isSubmitting={isActivating}
      />

      <SettleOrAnnulDialog
        open={settleDialogOpen}
        onClose={() => setSettleDialogOpen(false)}
        onSubmit={handleSettleSubmit}
        isSubmitting={isSettling}
        title="Saldar amonestación"
        description="Registra la verificación del cumplimiento para cerrar la sanción."
        buttonLabel="Saldar"
        variant="secondary"
      />

      <SettleOrAnnulDialog
        open={annulDialogOpen}
        onClose={() => setAnnulDialogOpen(false)}
        onSubmit={handleAnnulSubmit}
        isSubmitting={isAnnuling}
        title="Anular amonestación"
        description="Registra el motivo de la anulación. La sanción cesará inmediatamente."
        buttonLabel="Anular"
        variant="ghost"
      />
    </div>
  );
}