"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
import { WorkspaceMetricCard } from "./metric-card";
import { MorphingDialog } from "./morphing-dialog";
import { ServerErrorAlert } from "@/features/auth/components/server-error-alert";
import { useGroupDirectory } from "./use-group-directory";
import { countCurrentGroupAdministrators } from "./use-group-memberships";
import { useWorkspaceSession } from "./workspace-session-provider";
import { toAuthErrorView, type AuthErrorView } from "@/features/auth/errors";
import { apiClient } from "@/lib/api/client";
import type { Group } from "@/lib/bff/group-store";

export function AdminGroupsPage() {
  const router = useRouter();
  const { session } = useWorkspaceSession();
  const { users, groups, membershipsByGroup, isLoading, error, reload } = useGroupDirectory();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<Group | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [initialAdminUserId, setInitialAdminUserId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<AuthErrorView | null>(null);
  const isGlobalAdmin = session.user.globalRole === "GLOBAL_ADMIN";

  const assignedUserIds = useMemo(() => {
    const ids = new Set<string>();
    for (const memberships of Object.values(membershipsByGroup)) {
      for (const membership of memberships) {
        if (membership.status === "ACTIVE") ids.add(membership.userId);
      }
    }
    return ids;
  }, [membershipsByGroup]);
  const candidates = users.filter((user) => !assignedUserIds.has(user.id));
  const getAdminCount = (groupId: string): number =>
    countCurrentGroupAdministrators(membershipsByGroup[groupId] ?? []);

  useEffect(() => {
    if (!isGlobalAdmin) router.replace("/resumen");
  }, [isGlobalAdmin, router]);

  if (!isGlobalAdmin) return null;

  if (isLoading) return <LoadingState title="Consultando grupos" />;
  if (error) return <ErrorState title={error.title} description={error.description} code={error.code} onRetry={reload} />;

  function openCreateDialog(): void {
    setEditingGroup(null);
    setFormError(null);
    setName("");
    setDescription("");
    setInitialAdminUserId(candidates[0]?.id ?? "");
    setDialogOpen(true);
  }

  function openEditDialog(group: Group): void {
    setEditingGroup(group);
    setFormError(null);
    setName(group.name);
    setDescription(group.description);
    setDialogOpen(true);
  }

  async function submitGroup(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setIsSubmitting(true);
    setFormError(null);
    try {
      if (editingGroup) {
        await apiClient.patch("/groups/{groupId}", {
          params: { groupId: editingGroup.id },
          body: { name, description },
        });
        toast.success("Grupo actualizado");
      } else {
        await apiClient.post("/groups", {
          body: { name, description, initialAdminUserId },
          idempotencyOperation: `create-group:${name.toLocaleLowerCase("es")}`,
        });
        toast.success("Grupo creado", { description: `${name} ya tiene su primer administrador.` });
      }
      setName("");
      setDescription("");
      setInitialAdminUserId("");
      setEditingGroup(null);
      setDialogOpen(false);
      reload();
    } catch (caught) {
      setFormError(toAuthErrorView(caught));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function toggleGroup(group: Group): Promise<void> {
    if (group.active && !confirm(`¿Desactivar el grupo ${group.name}? Se conservará el historial y no se podrán crear nuevas operaciones.`)) return;
    try {
      await apiClient.patch("/groups/{groupId}", {
        params: { groupId: group.id },
        body: { active: !group.active },
      });
      toast.success(group.active ? "Grupo desactivado" : "Grupo activado");
      reload();
    } catch (caught) {
      toast.error(toAuthErrorView(caught).description);
    }
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">ADMINISTRACIÓN GLOBAL</p>
          <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-tight text-cud-text sm:text-4xl">Grupos de trabajo</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">
            Crea grupos con su primer administrador y conserva su estado operativo sin eliminar historial.
          </p>
        </div>
        <Button onClick={openCreateDialog} disabled={candidates.length === 0} className="w-full shrink-0 sm:w-auto">
          Crear grupo
        </Button>
      </div>

      <section aria-label="Indicadores de grupos" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <WorkspaceMetricCard label="Grupos" value={groups.length} />
        <WorkspaceMetricCard label="Activos" value={groups.filter((group) => group.active).length} />
        <WorkspaceMetricCard label="Inactivos" value={groups.filter((group) => !group.active).length} />
        <WorkspaceMetricCard label="Usuarios sin grupo" value={candidates.length} />
      </section>

      <section className="cud-card min-w-0 p-4 sm:p-6">
        <header className="mb-5">
          <h2 className="text-base font-semibold text-cud-text">Directorio de grupos</h2>
          <p className="mt-1 text-xs leading-5 text-cud-text-muted">Administradores actuales y estado operativo.</p>
        </header>
        {groups.length === 0 ? (
          <EmptyState title="Todavía no hay grupos" description="Crea el primer grupo de trabajo con su administrador inicial." action={<Button onClick={openCreateDialog}>Crear grupo</Button>} />
        ) : (
          <>
          <div className="space-y-3 md:hidden">
            {groups.map((group) => (
              <article key={group.id} className="rounded-md border border-cud-border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-medium text-cud-text">{group.name}</h3>
                    <p className="mt-1 break-words font-mono text-xs text-cud-text-muted">{group.id}</p>
                  </div>
                  <StatusBadge tone={group.active ? "success" : "info"} label={group.active ? "Activo" : "Inactivo"} />
                </div>
                <p className="mt-3 text-sm text-cud-text-muted">{group.description}</p>
                <p className="mt-2 font-mono text-xs text-cud-text-muted">Administradores: {getAdminCount(group.id)}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="secondary" className="min-h-11 px-3 text-sm" onClick={() => openEditDialog(group)}>Editar</Button>
                  <Button variant="ghost" className="min-h-11 px-3 text-sm" onClick={() => void toggleGroup(group)}>{group.active ? "Desactivar grupo" : "Activar grupo"}</Button>
                  <Button variant="ghost" className="min-h-11 px-3 text-sm" onClick={() => router.push("/miembros")}>Administrar miembros</Button>
                </div>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-cud-border font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">
                  <th scope="col" className="px-2 py-3 font-medium">Grupo</th>
                  <th scope="col" className="px-2 py-3 font-medium">Administradores</th>
                  <th scope="col" className="px-2 py-3 font-medium">Estado</th>
                  <th scope="col" className="px-2 py-3 text-right font-medium">Acción</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => (
                  <tr key={group.id} className="border-b border-cud-border/70 last:border-0">
                    <th scope="row" className="px-2 py-4">
                      <span className="block font-medium text-cud-text">{group.name}</span>
                      <span className="mt-1 block font-mono text-xs text-cud-text-muted">{group.id} · {group.description}</span>
                    </th>
                    <td className="px-2 py-4 font-mono text-xs">{getAdminCount(group.id)}</td>
                    <td className="px-2 py-4">
                      <StatusBadge tone={group.active ? "success" : "info"} label={group.active ? "Activo" : "Inactivo"} />
                    </td>
                    <td className="px-2 py-4">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button variant="secondary" className="min-h-11 px-3 text-sm" onClick={() => openEditDialog(group)}>Editar</Button>
                        <Button variant="ghost" className="min-h-11 px-3 text-sm" onClick={() => void toggleGroup(group)}>
                          {group.active ? "Desactivar grupo" : "Activar grupo"}
                        </Button>
                        <Button variant="ghost" className="min-h-11 px-3 text-sm" onClick={() => router.push("/miembros")}>Administrar miembros</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      <MorphingDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editingGroup ? "Editar grupo de trabajo" : "Crear grupo de trabajo"}
        description={editingGroup ? "Actualiza el nombre y la descripción sin perder el historial." : "Asigna el primer administrador. Después podrás incorporar un segundo líder."}
      >
        <form className="space-y-4" onSubmit={submitGroup}>
          {formError ? <ServerErrorAlert error={formError} /> : null}
          <Input label="Nombre del grupo" value={name} onChange={(event) => setName(event.target.value)} required />
          <Input label="Descripción" value={description} onChange={(event) => setDescription(event.target.value)} required />
          {!editingGroup ? <div className="flex flex-col gap-1.5">
            <label htmlFor="initial-admin" className="text-base font-medium text-cud-text">Administrador inicial</label>
            <select
              id="initial-admin"
              className="cud-field"
              value={initialAdminUserId}
              onChange={(event) => setInitialAdminUserId(event.target.value)}
              required
            >
              {candidates.map((user) => (
                <option key={user.id} value={user.id}>{user.firstName} {user.lastName} · {user.documentNumber}</option>
              ))}
            </select>
            <p className="text-sm leading-5 text-cud-text-muted">Solo usuarios sin una membresía activa.</p>
          </div> : null}
          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" className="w-full sm:w-auto" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button type="submit" className="w-full sm:w-auto" disabled={isSubmitting || (!editingGroup && candidates.length === 0)}>
              {isSubmitting ? "Guardando..." : editingGroup ? "Guardar cambios" : "Crear grupo"}
            </Button>
          </div>
        </form>
      </MorphingDialog>
    </div>
  );
}
