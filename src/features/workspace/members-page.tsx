"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
import { toAuthErrorView } from "@/features/auth/errors";
import { apiClient } from "@/lib/api/client";
import type { Membership, MembershipHistorySegment, User } from "@/lib/bff/group-store";
import { WorkspaceMetricCard } from "./metric-card";
import { MorphingDialog } from "./morphing-dialog";
import { useGroupDirectory } from "./use-group-directory";
import { countCurrentGroupAdministrators } from "./use-group-memberships";
import { useGroupMemberships } from "./use-group-memberships";
import { useWorkspaceSession } from "./workspace-session-provider";
import { getWorkspaceEnumLabel } from "./enum-label";

const STATUS_LABEL = {
  ACTIVE: "Activa",
  SUSPENDED: "Suspendida",
  ENDED: "Finalizada",
} as const;

interface MembershipForm {
  userId: string;
  groupRole: Membership["groupRole"];
  status: Membership["status"];
  period: string;
  reason: string;
}

export function MembersPage() {
  const router = useRouter();
  const { session } = useWorkspaceSession();
  const adminMembership = session.memberships.find(
    (membership) => membership.groupRole === "GROUP_ADMIN" && membership.status === "ACTIVE",
  );
  const isGlobalAdmin = session.user.globalRole === "GLOBAL_ADMIN";
  const { users, groups, isLoading: isDirectoryLoading, error: directoryError, reload: reloadDirectory } = useGroupDirectory(isGlobalAdmin);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const defaultGroupId = groups.find((group) => group.active)?.id ?? groups[0]?.id;
  const groupId = isGlobalAdmin
    ? groups.some((group) => group.id === selectedGroupId)
      ? selectedGroupId
      : defaultGroupId
    : adminMembership?.groupId;
  const [administratorsAtInput, setAdministratorsAtInput] = useState("");
  const [administratorsAt, setAdministratorsAt] = useState<string>();
  const { memberships, administrators, isLoading, error, reload } = useGroupMemberships(groupId, administratorsAt);
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<"create" | "edit" | "history" | null>(null);
  const [selected, setSelected] = useState<Membership | null>(null);
  const [history, setHistory] = useState<MembershipHistorySegment[]>([]);
  const [form, setForm] = useState<MembershipForm>({ userId: "", groupRole: "MEMBER", status: "ACTIVE", period: "2026-3", reason: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [userResults, setUserResults] = useState<User[]>([]);
  const [userSearchError, setUserSearchError] = useState<string | null>(null);

  useEffect(() => {
    if (!isGlobalAdmin && !adminMembership) router.replace("/carnet");
  }, [adminMembership, isGlobalAdmin, router]);

  useEffect(() => {
    if (dialog !== "create" || !isGlobalAdmin) return;

    const normalized = userSearch.trim();
    if (normalized.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      void apiClient
        .get("/users", {
          query: { query: normalized, page: 1, pageSize: 20 },
          signal: controller.signal,
        })
        .then((page) => {
          setUserResults(page.items);
          setUserSearchError(null);
        })
        .catch((caught) => {
          if (controller.signal.aborted) return;
          setUserResults([]);
          setUserSearchError(toAuthErrorView(caught).description);
        });
    }, 300);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [dialog, isGlobalAdmin, userSearch]);

  if (!isGlobalAdmin && !adminMembership) return null;
  if (isLoading || isDirectoryLoading) return <LoadingState title="Consultando miembros" />;
  const currentError = error ?? directoryError;
  if (currentError) {
    return <ErrorState title={currentError.title} description={currentError.description} code={currentError.code} onRetry={() => { reload(); reloadDirectory(); }} />;
  }
  if (isGlobalAdmin && groups.length === 0) {
    return <EmptyState title="No hay grupos para administrar" description="Crea primero un grupo de trabajo desde la administración global." />;
  }
  if (!groupId) return <LoadingState title="Seleccionando grupo" />;

  const groupName = groups.find((group) => group.id === groupId)?.name ?? adminMembership?.groupName ?? "Grupo de trabajo";
  const getMemberName = (userId: string): string | undefined => {
    const user = users.find((item) => item.id === userId);
    if (user) return `${user.firstName} ${user.lastName}`;
    return administrators.find((admin) => admin.userId === userId)?.userName;
  };
  const displayedAdministrators = administratorsAt
    ? administrators
    : memberships
        .filter((membership) => membership.groupRole === "GROUP_ADMIN" && membership.status === "ACTIVE")
        .map((membership) => ({
          userId: membership.userId,
          userName: getMemberName(membership.userId) ?? membership.userId,
          groupRole: membership.groupRole,
          since: null,
        }));
  const filtered = memberships.filter((membership) => {
    const haystack = `${getMemberName(membership.userId) ?? ""} ${membership.userId}`.toLocaleLowerCase("es");
    return haystack.includes(query.trim().toLocaleLowerCase("es"));
  });

  function openCreate(): void {
    setSelected(null);
    setUserSearch("");
    setUserResults([]);
    setUserSearchError(null);
    setForm({ userId: "", groupRole: "MEMBER", status: "ACTIVE", period: "2026-3", reason: "" });
    setDialog("create");
  }

  function openEdit(membership: Membership): void {
    setSelected(membership);
    setForm({ userId: membership.userId, groupRole: membership.groupRole, status: membership.status, period: membership.period, reason: "" });
    setDialog("edit");
  }

  function openHistory(membership: Membership): void {
    setSelected(membership);
    setHistory([]);
    setDialog("history");
    void apiClient.get("/groups/{groupId}/memberships/{userId}/history", {
      params: { groupId: membership.groupId, userId: membership.userId },
    }).then(setHistory).catch((caught) => toast.error(toAuthErrorView(caught).description));
  }

  function queryAdministrators(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setAdministratorsAt(administratorsAtInput);
  }

  function resetAdministratorsQuery(): void {
    setAdministratorsAtInput("");
    setAdministratorsAt(undefined);
  }

  function changeGroup(groupId: string): void {
    setSelectedGroupId(groupId);
    setAdministratorsAtInput("");
    setAdministratorsAt(undefined);
    setQuery("");
    setDialog(null);
    setSelected(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!groupId) return;
    if (dialog === "create" && !form.userId.trim()) {
      setUserSearchError("Selecciona una persona antes de guardar.");
      return;
    }
    setIsSubmitting(true);
    try {
      if (dialog === "create") {
        await apiClient.post("/groups/{groupId}/memberships", {
          params: { groupId },
          body: { userId: form.userId, groupRole: form.groupRole, period: form.period },
          idempotencyOperation: `create-membership:${groupId}:${form.userId}`,
        });
        toast.success("Membresía creada");
      } else if (dialog === "edit" && selected) {
        await apiClient.patch("/groups/{groupId}/memberships/{userId}", {
          params: { groupId, userId: selected.userId },
          body: { groupRole: form.groupRole, status: form.status, reason: form.reason },
        });
        toast.success("Membresía actualizada");
      }
      setDialog(null);
      reload();
      reloadDirectory();
    } catch (caught) {
      toast.error(toAuthErrorView(caught).description);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">{groupName} · COMUNIDAD</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cud-text sm:text-4xl">Miembros</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">Personas activas y membresías del grupo. Cada cambio conserva su historial.</p>
        </div>
        <Button onClick={openCreate}>Agregar miembro</Button>
      </div>

      {isGlobalAdmin ? (
        <div className="max-w-sm">
          <Input
            label="Grupo de trabajo"
            as="select"
            value={groupId ?? ""}
            onChange={(event) => changeGroup(event.target.value)}
          >
            {groups.map((group) => (
              <option key={group.id} value={group.id}>{group.name}</option>
            ))}
          </Input>
        </div>
      ) : null}

      <section aria-label="Indicadores de miembros" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <WorkspaceMetricCard label="Miembros activos" value={memberships.filter((membership) => membership.status === "ACTIVE").length} />
        <WorkspaceMetricCard label="Administradores" value={countCurrentGroupAdministrators(memberships)} />
        <WorkspaceMetricCard label="Suspendidos" value={memberships.filter((membership) => membership.status === "SUSPENDED").length} />
        <WorkspaceMetricCard label="Finalizadas" value={memberships.filter((membership) => membership.status === "ENDED").length} />
      </section>

      <section className="cud-card min-w-0 p-4 sm:p-6">
        <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div><h2 className="text-base font-semibold text-cud-text">Personas del grupo</h2><p className="mt-1 text-xs text-cud-text-muted">Consulta y edición de membresías con historial.</p></div>
          <div className="w-full sm:max-w-[280px]"><Input label="Buscar personas" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        </header>
        {filtered.length === 0 ? (
          <EmptyState title="Sin miembros coincidentes" description="Ajusta la búsqueda o agrega una nueva membresía." />
        ) : (
          <>
          <div className="space-y-3 md:hidden">
            {filtered.map((membership) => {
              const memberName = getMemberName(membership.userId);
              return (
                <article key={`${membership.groupId}-${membership.userId}`} className="rounded-md border border-cud-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-medium text-cud-text">{memberName ?? membership.userId}</h3>
                      <p className="mt-1 break-all font-mono text-xs text-cud-text-muted">{membership.userId}</p>
                    </div>
                    <StatusBadge tone={membership.status === "ACTIVE" ? "success" : membership.status === "SUSPENDED" ? "warning" : "info"} label={STATUS_LABEL[membership.status]} />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                    <div><dt className="text-cud-text-muted">Rol</dt><dd className="mt-1 text-cud-text">{getWorkspaceEnumLabel(membership.groupRole)}</dd></div>
                    <div><dt className="text-cud-text-muted">Periodo</dt><dd className="mt-1 font-mono text-cud-text">{membership.period}</dd></div>
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => openEdit(membership)}>Editar</Button>
                    <Button size="sm" variant="ghost" onClick={() => openHistory(membership)}>Historial</Button>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead><tr className="border-b border-cud-border font-mono text-[10px] uppercase text-cud-text-muted"><th className="px-2 py-3">Persona</th><th className="px-2 py-3">Rol</th><th className="px-2 py-3">Estado</th><th className="px-2 py-3">Periodo</th><th className="px-2 py-3 text-right">Acciones</th></tr></thead>
              <tbody>{filtered.map((membership) => {
                const memberName = getMemberName(membership.userId);
                return (
                  <tr key={`${membership.groupId}-${membership.userId}`} className="border-b border-cud-border/70 last:border-0">
                    <th scope="row" className="px-2 py-4"><span className="block font-medium">{memberName ?? membership.userId}</span><span className="font-mono text-xs text-cud-text-muted">{membership.userId}</span></th>
                    <td className="px-2 py-4 text-xs">{getWorkspaceEnumLabel(membership.groupRole)}</td>
                    <td className="px-2 py-4"><StatusBadge tone={membership.status === "ACTIVE" ? "success" : membership.status === "SUSPENDED" ? "warning" : "info"} label={STATUS_LABEL[membership.status]} /></td>
                    <td className="px-2 py-4 font-mono text-xs">{membership.period}</td>
                    <td className="px-2 py-4"><div className="flex flex-wrap justify-end gap-2"><Button size="sm" variant="secondary" onClick={() => openEdit(membership)}>Editar</Button><Button size="sm" variant="ghost" onClick={() => openHistory(membership)}>Historial</Button></div></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          </>
        )}
      </section>

      <section className="cud-card p-4 sm:p-6" aria-labelledby="admins-title">
        <h2 id="admins-title" className="text-base font-semibold text-cud-text">
          {administratorsAt ? "Administradores en la fecha consultada" : "Administradores vigentes"}
        </h2>
        <p className="mt-1 text-xs text-cud-text-muted">Consulta quién administraba el grupo en un momento específico.</p>
        <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={queryAdministrators}>
          <div className="w-full sm:max-w-sm">
            <Input
              label="Consultar a la fecha"
              type="datetime-local"
              value={administratorsAtInput}
              onChange={(event) => setAdministratorsAtInput(event.target.value)}
              helperText="Se envía la hora local sin conversión a UTC."
              required
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Consultar administradores</Button>
            {administratorsAt ? <Button type="button" variant="secondary" onClick={resetAdministratorsQuery}>Ver vigentes</Button> : null}
          </div>
        </form>
        {displayedAdministrators.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title={administratorsAt ? "Sin administradores para esa fecha" : "Sin administradores vigentes"}
              description="No se encontraron administradores con los datos disponibles para este grupo."
            />
          </div>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {displayedAdministrators.map((admin) => (
              <li key={admin.userId} className="rounded-md border border-cud-border p-4">
                <p className="font-medium">{admin.userName}</p>
                <p className="mt-1 font-mono text-xs text-cud-text-muted">
                  {getWorkspaceEnumLabel(admin.groupRole)} · {admin.since ? `desde ${new Intl.DateTimeFormat("es-CO", { dateStyle: "medium" }).format(new Date(admin.since))}` : "vigente"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <MorphingDialog
        open={dialog !== null && dialog !== "history"}
        onOpenChange={(open) => { if (!open) setDialog(null); }}
        title={dialog === "create" ? "Agregar miembro" : "Editar membresía"}
        description="Los cambios de rol y estado crean un nuevo segmento en el historial."
      >
        <form className="space-y-4" onSubmit={submit}>
          {dialog === "create" && isGlobalAdmin ? (
            <>
              <Input
                label="Buscar persona"
                value={userSearch}
                onChange={(event) => {
                  const nextSearch = event.target.value;
                  setUserSearch(nextSearch);
                  if (nextSearch.trim().length < 2) {
                    setUserResults([]);
                    setUserSearchError(null);
                  }
                }}
                helperText="Busca por nombre, documento o correo."
                placeholder="Ejemplo: Valentina Rojas"
                aria-controls="membership-user-results"
              />
              {userSearchError ? (
                <p role="alert" className="text-sm font-medium text-cud-danger">
                  {userSearchError}
                </p>
              ) : null}
              <div id="membership-user-results" className="max-h-52 space-y-2 overflow-y-auto" aria-live="polite">
                {userResults.map((user) => (
                  <button
                    type="button"
                    key={user.id}
                    className={`flex min-h-11 w-full items-start justify-between gap-3 rounded-md border px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cud-focus ${
                      form.userId === user.id
                        ? "border-cud-accent bg-cud-surface-muted"
                        : "border-cud-border hover:bg-cud-surface-muted"
                    }`}
                    onClick={() => {
                      setForm((current) => ({ ...current, userId: user.id }));
                      setUserSearch(`${user.firstName} ${user.lastName}`);
                      setUserResults([]);
                    }}
                    aria-pressed={form.userId === user.id}
                  >
                    <span className="min-w-0">
                      <span className="block font-medium text-cud-text">
                        {user.firstName} {user.lastName}
                      </span>
                      <span className="mt-1 block break-all font-mono text-[10px] text-cud-text-muted">
                        {user.documentNumber} · {user.email}
                      </span>
                    </span>
                    <span className="font-mono text-[10px] text-cud-text-muted">
                      {user.id}
                    </span>
                  </button>
                ))}
              </div>
              {form.userId ? (
                <p className="rounded-md border border-cud-border bg-cud-surface-muted px-3 py-2 font-mono text-xs text-cud-text">
                  Usuario seleccionado: {form.userId}
                </p>
              ) : null}
              <input type="hidden" name="userId" value={form.userId} required />
            </>
          ) : (
            <Input
              label={dialog === "edit" ? "Identificador de usuario" : "Identificador interno de usuario"}
              value={form.userId}
              onChange={(event) => setForm((current) => ({ ...current, userId: event.target.value }))}
              helperText={
                dialog === "create"
                  ? "El directorio de usuarios no está disponible para administradores de grupo. Solicita el identificador interno a administración."
                  : undefined
              }
              readOnly={dialog === "edit"}
              required
            />
          )}
          <Input label="Rol en el grupo" as="select" value={form.groupRole} onChange={(event) => setForm((current) => ({ ...current, groupRole: event.target.value as Membership["groupRole"] }))}><option value="MEMBER">Miembro</option><option value="GROUP_ADMIN">Administrador de grupo</option></Input>
          {dialog === "create" ? <Input label="Periodo" value={form.period} onChange={(event) => setForm((current) => ({ ...current, period: event.target.value }))} required /> : (
            <Input label="Estado" as="select" value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as Membership["status"] }))}><option value="ACTIVE">Activa</option><option value="SUSPENDED">Suspendida</option><option value="ENDED">Finalizada</option></Input>
          )}
          {dialog === "edit" ? <Input label="Motivo del cambio" as="textarea" rows={3} value={form.reason} onChange={(event) => setForm((current) => ({ ...current, reason: event.target.value }))} required /> : null}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button variant="secondary" onClick={() => setDialog(null)}>Cancelar</Button><Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Guardando..." : "Guardar"}</Button></div>
        </form>
      </MorphingDialog>

      <MorphingDialog
        open={dialog === "history"}
        onOpenChange={(open) => { if (!open) setDialog(null); }}
        title="Historial de membresía"
        description={selected ? `${getMemberName(selected.userId) ?? selected.userId} · ${selected.groupId}` : undefined}
      >
        {history.length === 0 ? <EmptyState title="Sin segmentos" description="No hay cambios históricos para esta membresía." /> : (
          <ol className="space-y-3">{history.map((segment, index) => <li key={`${segment.fechaIngreso}-${index}`} className="border-l-2 border-cud-accent pl-3"><p className="font-mono text-xs text-cud-text-muted">{new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", hourCycle: "h23" }).format(new Date(segment.fechaIngreso))}{segment.fechaFin ? ` → ${new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", hourCycle: "h23" }).format(new Date(segment.fechaFin))}` : " → actual"}</p><p className="mt-1 text-sm font-medium">{getWorkspaceEnumLabel(segment.groupRole)} · {STATUS_LABEL[segment.status]} · {segment.period}</p></li>)}</ol>
        )}
      </MorphingDialog>
    </div>
  );
}
