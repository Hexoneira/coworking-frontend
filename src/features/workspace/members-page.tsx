"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
import { WorkspaceMetricCard } from "./metric-card";
import { useGroupDirectory } from "./use-group-directory";
import { useGroupMemberships } from "./use-group-memberships";
import { useWorkspaceSession } from "./workspace-session-provider";

const STATUS_LABEL = {
  ACTIVE: "Activa",
  SUSPENDED: "Suspendida",
  ENDED: "Finalizada",
} as const;

export function MembersPage() {
  const router = useRouter();
  const { session } = useWorkspaceSession();
  const adminMembership = session.memberships.find(
    (membership) => membership.groupRole === "GROUP_ADMIN" && membership.status === "ACTIVE",
  );
  const groupId = adminMembership?.groupId;
  const isGlobalAdmin = session.user.globalRole === "GLOBAL_ADMIN";
  const {
    users,
    groups,
    isLoading: isDirectoryLoading,
    error: directoryError,
    reload: reloadDirectory,
  } = useGroupDirectory(isGlobalAdmin);
  const { memberships, administrators, isLoading, error, reload } = useGroupMemberships(groupId);
  const [query, setQuery] = useState("");

  if (!adminMembership) {
    router.replace("/carnet");
    return null;
  }

  if (isLoading || isDirectoryLoading) return <LoadingState title="Consultando miembros" />;
  const currentError = error ?? directoryError;
  if (currentError) {
    return (
      <ErrorState
        title={currentError.title}
        description={currentError.description}
        code={currentError.code}
        onRetry={() => {
          reload();
          reloadDirectory();
        }}
      />
    );
  }

  const groupName = groups.find((group) => group.id === groupId)?.name ?? adminMembership.groupName;
  const activeCount = memberships.filter((membership) => membership.status === "ACTIVE").length;
  const getMemberName = (userId: string): string | undefined => {
    const user = users.find((item) => item.id === userId);
    if (user) return `${user.firstName} ${user.lastName}`;
    return administrators.find((admin) => admin.userId === userId)?.userName;
  };
  const filtered = memberships.filter((membership) => {
    const haystack = `${getMemberName(membership.userId) ?? ""} ${membership.userId}`.toLocaleLowerCase("es");
    return haystack.includes(query.trim().toLocaleLowerCase("es"));
  });

  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">{groupName} · COMUNIDAD</p>
        <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-tight text-cud-text sm:text-4xl">Miembros</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">
          Personas activas y membresías del grupo. Los cambios de membresía conservan su historial.
        </p>
      </div>

      <section aria-label="Indicadores de miembros" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <WorkspaceMetricCard label="Miembros activos" value={activeCount} />
        <WorkspaceMetricCard label="Administradores" value={administrators.length} />
        <WorkspaceMetricCard label="Suspendidos" value={memberships.filter((membership) => membership.status === "SUSPENDED").length} />
        <WorkspaceMetricCard label="Finalizadas" value={memberships.filter((membership) => membership.status === "ENDED").length} />
      </section>

      <section className="cud-card min-w-0 p-4 sm:p-6">
        <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-cud-text">Personas del grupo</h2>
            <p className="mt-1 text-xs leading-5 text-cud-text-muted">Consulta de membresías y administradores vigentes.</p>
          </div>
          <div className="w-full sm:max-w-[280px]">
            <Input label="Buscar personas" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
        </header>

        {filtered.length === 0 ? (
          <EmptyState title="Sin miembros coincidentes" description="Ajusta el término de búsqueda para encontrar una persona." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-cud-border font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">
                  <th scope="col" className="px-2 py-3 font-medium">Persona</th>
                  <th scope="col" className="px-2 py-3 font-medium">Rol</th>
                  <th scope="col" className="px-2 py-3 font-medium">Estado</th>
                  <th scope="col" className="px-2 py-3 font-medium">Periodo</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((membership) => {
                  const memberName = getMemberName(membership.userId);
                  return (
                    <tr key={`${membership.groupId}-${membership.userId}`} className="border-b border-cud-border/70 last:border-0">
                      <th scope="row" className="px-2 py-4">
                        <span className="block font-medium text-cud-text">
                          {memberName ?? membership.userId}
                        </span>
                        <span className="mt-1 block font-mono text-xs text-cud-text-muted">{membership.userId}</span>
                      </th>
                      <td className="px-2 py-4 font-mono text-xs">{membership.groupRole}</td>
                      <td className="px-2 py-4">
                        <StatusBadge
                          tone={membership.status === "ACTIVE" ? "success" : membership.status === "SUSPENDED" ? "warning" : "info"}
                          label={STATUS_LABEL[membership.status]}
                        />
                      </td>
                      <td className="px-2 py-4 font-mono text-xs">{membership.period}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="cud-card min-w-0 p-4 sm:p-6" aria-labelledby="admins-title">
        <h2 id="admins-title" className="text-base font-semibold text-cud-text">Administradores vigentes</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {administrators.map((admin) => (
            <li key={admin.userId} className="rounded-md border border-cud-border p-4">
              <p className="font-medium text-cud-text">{admin.userName}</p>
              <p className="mt-1 font-mono text-xs text-cud-text-muted">{admin.groupRole} · desde {new Intl.DateTimeFormat("es-CO", { dateStyle: "medium" }).format(new Date(admin.since))}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
