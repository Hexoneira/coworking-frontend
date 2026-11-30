"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
import { WorkspaceMetricCard } from "./metric-card";
import { useGroupDirectory } from "./use-group-directory";
import { useWorkspaceSession } from "./workspace-session-provider";

export function AdminUsersPage() {
  const router = useRouter();
  const { session } = useWorkspaceSession();
  const { users, groups, isLoading, error, reload } = useGroupDirectory();
  const [query, setQuery] = useState("");
  const isGlobalAdmin = session.user.globalRole === "GLOBAL_ADMIN";

  const filteredUsers = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("es");
    if (!normalized) return users;
    return users.filter((user) =>
      `${user.firstName} ${user.lastName} ${user.documentNumber} ${user.email}`
        .toLocaleLowerCase("es")
        .includes(normalized),
    );
  }, [query, users]);

  if (!isGlobalAdmin) {
    router.replace("/resumen");
    return null;
  }

  if (isLoading) return <LoadingState title="Consultando usuarios" />;
  if (error) return <ErrorState title={error.title} description={error.description} code={error.code} onRetry={reload} />;

  const activeUsers = users.filter((user) => user.active).length;
  const globalAdmins = users.filter((user) => user.globalRole === "GLOBAL_ADMIN").length;

  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">ADMINISTRACIÓN GLOBAL</p>
        <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-tight text-cud-text sm:text-4xl">Usuarios</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">
          Directorio real de cuentas y su grupo primario. La creación y el restablecimiento de contraseñas se implementan en el siguiente corte.
        </p>
      </div>

      <section aria-label="Indicadores de usuarios" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <WorkspaceMetricCard label="Cuentas" value={users.length} />
        <WorkspaceMetricCard label="Activas" value={activeUsers} />
        <WorkspaceMetricCard label="Administración global" value={globalAdmins} />
        <WorkspaceMetricCard label="Grupos" value={groups.length} />
      </section>

      <section className="cud-card min-w-0 p-4 sm:p-6">
        <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-cud-text">Directorio de usuarios</h2>
            <p className="mt-1 text-xs leading-5 text-cud-text-muted">Busca por nombre, documento o correo.</p>
          </div>
          <div className="w-full sm:max-w-[280px]">
            <Input label="Buscar usuarios" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
        </header>

        {filteredUsers.length === 0 ? (
          <EmptyState title="Sin usuarios coincidentes" description="Ajusta el término de búsqueda para encontrar una cuenta." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-cud-border font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">
                  <th scope="col" className="px-2 py-3 font-medium">Usuario</th>
                  <th scope="col" className="px-2 py-3 font-medium">Rol global</th>
                  <th scope="col" className="px-2 py-3 font-medium">Grupo primario</th>
                  <th scope="col" className="px-2 py-3 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user) => (
                  <tr key={user.id} className="border-b border-cud-border/70 last:border-0">
                    <th scope="row" className="px-2 py-4">
                      <span className="block font-medium text-cud-text">{user.firstName} {user.lastName}</span>
                      <span className="mt-1 block font-mono text-xs text-cud-text-muted">{user.documentNumber} · {user.email}</span>
                    </th>
                    <td className="px-2 py-4 font-mono text-xs">{user.globalRole}</td>
                    <td className="px-2 py-4 font-mono text-xs">{user.primaryGroupId}</td>
                    <td className="px-2 py-4">
                      <StatusBadge tone={user.active ? "success" : "danger"} label={user.active ? "Activa" : "Inactiva"} />
                    </td>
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
