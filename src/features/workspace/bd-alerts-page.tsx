"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState } from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
import { ServerErrorAlert } from "@/features/auth/components/server-error-alert";
import { toAuthErrorView, type AuthErrorView } from "@/features/auth/errors";
import {
  getGroupsWithoutMembers,
  getInactiveUsers,
  getUsersWithoutGroup,
  type GroupsWithoutMembersAlert,
  type InactiveUsersAlert,
  type UsersWithoutGroupAlert,
} from "@/lib/api/bd-requirements";
import { SqlBlock } from "./sql-block";

const ALERT_SQL = {
  groups: `SELECT g.id_grupo, g.nombre, g.fecha_creacion
FROM "GrupoTrabajo" g
WHERE g.estado_activo = TRUE
  AND NOT EXISTS (
    SELECT 1 FROM "Membresia_Grupo" m
    WHERE m.id_codgrupo = g.id_grupo AND m.estado = 'activo'
  )
ORDER BY g.nombre`,
  users: `SELECT u.codigo, u.nombres, u.apellidos, u.correo
FROM "Usuario" u
WHERE NOT EXISTS (
  SELECT 1 FROM "Membresia_Grupo" m
  WHERE m.codigo_usuario = u.codigo AND m.estado = 'activo'
)
ORDER BY u.codigo`,
  inactive: `SELECT u.codigo, u.nombres, u.apellidos, h.fecha_fin
FROM "Usuario" u
JOIN "HistoricoMembresia" h ON h.codigo_usuario = u.codigo
WHERE u.estado_activo = FALSE
  AND h.fecha_fin < %(cutoff)s   -- parámetro: hace N días
ORDER BY h.fecha_fin DESC`,
};

export function BdAlertsPage() {
  const [groups, setGroups] = useState<GroupsWithoutMembersAlert | null>(null);
  const [users, setUsers] = useState<UsersWithoutGroupAlert | null>(null);
  const [inactive, setInactive] = useState<InactiveUsersAlert | null>(null);
  const [error, setError] = useState<AuthErrorView | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const [attempt, setAttempt] = useState(0);
  const load = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let active = true;

    async function loadAlerts(): Promise<void> {
      setIsLoading(true);
      setError(null);
      try {
        const [g, u, i] = await Promise.all([
          getGroupsWithoutMembers(),
          getUsersWithoutGroup(),
          getInactiveUsers(30),
        ]);
        if (!active) return;
        setGroups(g);
        setUsers(u);
        setInactive(i);
      } catch (caught) {
        if (active) setError(toAuthErrorView(caught));
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadAlerts();
    return () => {
      active = false;
    };
  }, [attempt]);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">PROYECTO BD · REQUISITO 5</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cud-text sm:text-4xl">Alertas del negocio</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">
            Cada alerta usa NOT EXISTS (subconsulta correlacionada) para detectar lo que falta, no lo que sobra.
          </p>
        </div>
        <Button variant="secondary" onClick={() => void load()} disabled={isLoading}>
          {isLoading ? "Consultando..." : "Recargar alertas"}
        </Button>
      </div>

      <SqlBlock title="Patrón de alerta (NOT EXISTS)" sql={ALERT_SQL.groups} note="anti-join" />

      {error ? <ServerErrorAlert error={error} /> : null}
      {isLoading && !groups ? <LoadingState title="Evaluando alertas" /> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="cud-card p-4 sm:p-5" aria-label="Grupos sin miembros">
          <header className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-cud-text">Grupos activos sin miembros</h2>
            <StatusBadge tone={groups && groups.groupsWithoutMembers.length > 0 ? "warning" : "success"} label={groups ? String(groups.groupsWithoutMembers.length) : "-"} />
          </header>
          {groups?.groupsWithoutMembers.length === 0 ? (
            <EmptyState title="Sin alertas" description="Todos los grupos activos tienen al menos un miembro." />
          ) : (
            <ul className="space-y-2">
              {groups?.groupsWithoutMembers.map((g) => (
                <li key={g.groupId} className="rounded-md border border-cud-border px-3 py-2">
                  <p className="text-sm font-medium">{g.name}</p>
                  <p className="font-mono text-[10px] text-cud-text-muted">{g.groupId} · creado {g.createdAt}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="cud-card p-4 sm:p-5" aria-label="Usuarios sin grupo">
          <header className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-cud-text">Usuarios sin grupo activo</h2>
            <StatusBadge tone={users && users.usersWithoutGroup.length > 0 ? "warning" : "success"} label={users ? String(users.usersWithoutGroup.length) : "-"} />
          </header>
          {users?.usersWithoutGroup.length === 0 ? (
            <EmptyState title="Sin alertas" description="Todos los usuarios pertenecen a un grupo activo." />
          ) : (
            <ul className="space-y-2">
              {users?.usersWithoutGroup.map((u) => (
                <li key={u.userId} className="rounded-md border border-cud-border px-3 py-2">
                  <p className="text-sm font-medium">{u.name}</p>
                  <p className="font-mono text-[10px] text-cud-text-muted">{u.userId} · {u.email}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="cud-card p-4 sm:p-5" aria-label="Usuarios inactivos">
          <header className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-cud-text">Inactivos hace 30+ días</h2>
            <StatusBadge tone={inactive && inactive.inactiveUsers.length > 0 ? "danger" : "success"} label={inactive ? String(inactive.inactiveUsers.length) : "-"} />
          </header>
          {inactive?.inactiveUsers.length === 0 ? (
            <EmptyState title="Sin alertas" description="No hay usuarios inactivos con membresía vencida en los últimos 30 días." />
          ) : (
            <ul className="space-y-2">
              {inactive?.inactiveUsers.map((u) => (
                <li key={u.userId} className="rounded-md border border-cud-border px-3 py-2">
                  <p className="text-sm font-medium">{u.name}</p>
                  <p className="font-mono text-[10px] text-cud-text-muted">{u.userId} · fin membresía {u.membershipEnd}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SqlBlock title="Usuarios sin grupo (NOT EXISTS)" sql={ALERT_SQL.users} />
        <SqlBlock title="Inactivos con membresía vencida (parámetro de fecha)" sql={ALERT_SQL.inactive} note="%(cutoff)s" />
      </div>
    </div>
  );
}
