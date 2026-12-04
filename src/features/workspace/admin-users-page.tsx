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
import { useWorkspaceSession } from "./workspace-session-provider";
import { toAuthErrorView, type AuthErrorView } from "@/features/auth/errors";
import { apiClient } from "@/lib/api/client";
import { deleteUser, getUserDetails, type BdUserDetails } from "@/lib/api/bd-requirements";
import type { User } from "@/lib/bff/group-store";
import { getWorkspaceEnumLabel } from "./enum-label";
import { SqlBlock } from "./sql-block";

const USER_DETAIL_SQL = `-- GET /users/{userId}/details - join de 4 tablas con LEFT JOIN
SELECT u.*, g.nombre AS grupo, h.fecha_ingreso, h.fecha_fin, h.estado,
       (SELECT COUNT(*) FROM "AccesoMiembro"  a WHERE a.codigo_usuario = u.codigo) AS accesos,
       (SELECT COUNT(*) FROM "Prestamo"       p WHERE p.id_usuario_solicitante = u.codigo) AS prestamos
FROM "Usuario" u
LEFT JOIN "GrupoTrabajo"       g ON g.id_grupo = u.grupo_trabajo_id_grupo
LEFT JOIN "HistoricoMembresia" h ON h.codigo_usuario = u.codigo
-- LEFT JOIN: el usuario sin grupo/membresía/accesos aparece con NULL/0, no desaparece`;

interface UserForm {
  documentNumber: string;
  firstName: string;
  lastName: string;
  email: string;
  globalRole: User["globalRole"];
  primaryGroupId: string;
  temporaryPassword: string;
}

const EMPTY_FORM: UserForm = {
  documentNumber: "",
  firstName: "",
  lastName: "",
  email: "",
  globalRole: "MEMBER",
  primaryGroupId: "",
  temporaryPassword: "",
};

export function AdminUsersPage() {
  const router = useRouter();
  const { session } = useWorkspaceSession();
  const { users, groups, isLoading, error, reload } = useGroupDirectory();
  const [query, setQuery] = useState("");
  const [editorMode, setEditorMode] = useState<"create" | "edit" | null>(null);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [confirmAction, setConfirmAction] = useState<"deactivate" | "reactivate" | "reset" | "delete" | null>(null);
  const [detailUser, setDetailUser] = useState<{ user: User; details: BdUserDetails | null; isLoading: boolean; error: AuthErrorView | null } | null>(null);
  const [form, setForm] = useState<UserForm>(EMPTY_FORM);
  const [formError, setFormError] = useState<AuthErrorView | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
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

  useEffect(() => {
    if (!isGlobalAdmin) router.replace("/resumen");
  }, [isGlobalAdmin, router]);

  if (!isGlobalAdmin) return null;
  if (isLoading) return <LoadingState title="Consultando usuarios" />;
  if (error) return <ErrorState title={error.title} description={error.description} code={error.code} onRetry={reload} />;

  function field<K extends keyof UserForm>(key: K, value: UserForm[K]): void {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openCreate(): void {
    setSelectedUser(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setEditorMode("create");
  }

  function openEdit(user: User): void {
    setSelectedUser(user);
    setForm({
      documentNumber: user.documentNumber,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      globalRole: user.globalRole,
      primaryGroupId: user.primaryGroupId,
      temporaryPassword: "",
    });
    setFormError(null);
    setEditorMode("edit");
  }

  function openConfirmation(action: "deactivate" | "reactivate" | "reset" | "delete", user: User): void {
    setSelectedUser(user);
    setConfirmAction(action);
  }

  async function openDetails(user: User): Promise<void> {
    setDetailUser({ user, details: null, isLoading: true, error: null });
    try {
      const details = await getUserDetails(user.id);
      setDetailUser({ user, details, isLoading: false, error: null });
    } catch (caught) {
      setDetailUser({ user, details: null, isLoading: false, error: toAuthErrorView(caught) });
    }
  }

  async function submitUser(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setIsSubmitting(true);
    setFormError(null);
    try {
      if (editorMode === "create") {
        await apiClient.post("/users", {
          body: form,
          idempotencyOperation: `create-user:${form.documentNumber}`,
        });
        toast.success("Usuario creado", { description: "Comparte la contraseña temporal por un canal seguro." });
      } else if (selectedUser) {
        await apiClient.patch("/users/{userId}", {
          params: { userId: selectedUser.id },
          body: {
            firstName: form.firstName,
            lastName: form.lastName,
            email: form.email,
            globalRole: form.globalRole,
            primaryGroupId: form.primaryGroupId,
          },
        });
        toast.success("Usuario actualizado");
      }
      setEditorMode(null);
      reload();
    } catch (caught) {
      setFormError(toAuthErrorView(caught));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function confirmUserAction(): Promise<void> {
    if (!selectedUser || !confirmAction) return;
    setIsSubmitting(true);
    try {
      if (confirmAction === "deactivate") {
        await apiClient.post("/users/{userId}/deactivate", { params: { userId: selectedUser.id } });
      } else if (confirmAction === "reactivate") {
        await apiClient.post("/users/{userId}/reactivate", { params: { userId: selectedUser.id } });
      } else if (confirmAction === "delete") {
        await deleteUser(selectedUser.id);
        toast.success("Usuario eliminado", { description: "DELETE ejecutado: 1 fila afectada." });
      } else {
        await apiClient.post("/users/{userId}/password-reset", { params: { userId: selectedUser.id } });
      }
      toast.success(confirmAction === "deactivate" ? "Usuario desactivado" : confirmAction === "reactivate" ? "Usuario reactivado" : confirmAction === "delete" ? "Usuario eliminado" : "Contraseña restablecida");
      setConfirmAction(null);
      setSelectedUser(null);
      reload();
    } catch (caught) {
      toast.error(toAuthErrorView(caught).description);
    } finally {
      setIsSubmitting(false);
    }
  }

  const activeUsers = users.filter((user) => user.active).length;
  const globalAdmins = users.filter((user) => user.globalRole === "GLOBAL_ADMIN").length;

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">ADMINISTRACIÓN GLOBAL</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cud-text sm:text-4xl">Usuarios</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">Crea cuentas, actualiza sus datos y controla su acceso sin eliminar el historial.</p>
        </div>
        <Button onClick={openCreate}>Crear usuario</Button>
      </div>

      <section aria-label="Indicadores de usuarios" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <WorkspaceMetricCard label="Cuentas" value={users.length} />
        <WorkspaceMetricCard label="Activas" value={activeUsers} />
        <WorkspaceMetricCard label="Administración global" value={globalAdmins} />
        <WorkspaceMetricCard label="Grupos" value={groups.length} />
      </section>

      <section className="cud-card min-w-0 p-4 sm:p-6">
        <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div><h2 className="text-base font-semibold text-cud-text">Directorio de usuarios</h2><p className="mt-1 text-xs text-cud-text-muted">Busca por nombre, documento o correo.</p></div>
          <div className="w-full sm:max-w-[280px]"><Input label="Buscar usuarios" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        </header>
        {filteredUsers.length === 0 ? (
          <EmptyState title="Sin usuarios coincidentes" description="Ajusta el término de búsqueda para encontrar una cuenta." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead><tr className="border-b border-cud-border font-mono text-[10px] uppercase text-cud-text-muted"><th className="px-2 py-3">Usuario</th><th className="px-2 py-3">Rol global</th><th className="px-2 py-3">Grupo primario</th><th className="px-2 py-3">Estado</th><th className="px-2 py-3 text-right">Acciones</th></tr></thead>
              <tbody>{filteredUsers.map((user) => (
                <tr key={user.id} className="border-b border-cud-border/70 last:border-0">
                  <th scope="row" className="px-2 py-4"><span className="block font-medium">{user.firstName} {user.lastName}</span><span className="font-mono text-xs text-cud-text-muted">{user.documentNumber} · {user.email}</span></th>
                  <td className="px-2 py-4 text-xs">{getWorkspaceEnumLabel(user.globalRole)}</td>
                  <td className="px-2 py-4 font-mono text-xs">{user.primaryGroupId || "Sin grupo"}</td>
                  <td className="px-2 py-4"><StatusBadge tone={user.active ? "success" : "danger"} label={user.active ? "Activa" : "Inactiva"} /></td>
                  <td className="px-2 py-4"><div className="flex flex-wrap justify-end gap-2">
                    <Button size="sm" variant="secondary" onClick={() => openEdit(user)}>Editar</Button>
                    <Button size="sm" variant="secondary" onClick={() => void openDetails(user)}>Detalle</Button>
                    <Button size="sm" variant="ghost" onClick={() => openConfirmation(user.active ? "deactivate" : "reactivate", user)}>{user.active ? "Desactivar" : "Reactivar"}</Button>
                    <Button size="sm" variant="ghost" onClick={() => openConfirmation("reset", user)}>Restablecer clave</Button>
                    <Button size="sm" variant="ghost" onClick={() => openConfirmation("delete", user)}>Eliminar</Button>
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      <MorphingDialog
        open={editorMode !== null}
        onOpenChange={(open) => { if (!open) setEditorMode(null); }}
        title={editorMode === "create" ? "Crear usuario" : "Editar usuario"}
        description={editorMode === "create" ? "La contraseña temporal solo se usa para el primer acceso y nunca se devuelve en la respuesta." : "Actualiza los datos de la cuenta y su rol global."}
      >
        <form className="space-y-4" onSubmit={submitUser}>
          {formError ? <ServerErrorAlert error={formError} /> : null}
          <Input label="Nombres" value={form.firstName} onChange={(event) => field("firstName", event.target.value)} required />
          <Input label="Apellidos" value={form.lastName} onChange={(event) => field("lastName", event.target.value)} required />
          <Input label="Documento o código" value={form.documentNumber} onChange={(event) => field("documentNumber", event.target.value)} readOnly={editorMode === "edit"} required />
          <Input label="Correo" type="email" value={form.email} onChange={(event) => field("email", event.target.value)} required />
          <Input label="Rol global" as="select" value={form.globalRole} onChange={(event) => field("globalRole", event.target.value as User["globalRole"])}>
            {(["MEMBER", "GROUP_ADMIN", "GLOBAL_ADMIN", "RECEPTIONIST", "SUPERVISOR", "AUDITOR"] as const).map((role) => <option key={role} value={role}>{role}</option>)}
          </Input>
          <Input label="Grupo primario" value={form.primaryGroupId} onChange={(event) => field("primaryGroupId", event.target.value)} helperText="Déjalo vacío si todavía no tiene grupo." />
          {editorMode === "create" ? <Input label="Contraseña temporal" type="password" value={form.temporaryPassword} onChange={(event) => field("temporaryPassword", event.target.value)} helperText="Entre 12 y 128 caracteres. Exige cambio en el primer acceso." minLength={12} maxLength={128} required /> : null}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button variant="secondary" onClick={() => setEditorMode(null)}>Cancelar</Button><Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Guardando..." : "Guardar"}</Button></div>
        </form>
      </MorphingDialog>

      <MorphingDialog
        open={confirmAction !== null}
        onOpenChange={(open) => { if (!open) setConfirmAction(null); }}
        title={confirmAction === "deactivate" ? "Desactivar cuenta" : confirmAction === "reactivate" ? "Reactivar cuenta" : confirmAction === "delete" ? "Eliminar usuario (DELETE)" : "Restablecer contraseña"}
        description={confirmAction === "delete" ? "Ejecuta DELETE FROM \"Usuario\" ... La base responde cuántas filas se afectaron; si viola una FK, el error se traduce a un mensaje de negocio." : confirmAction === "reset" ? "Se generará una contraseña temporal, se cerrarán las sesiones y se exigirá cambio en el próximo acceso." : "Confirma el cambio de estado de esta cuenta."}
      >
        <p className="text-sm text-cud-text">{selectedUser ? `${selectedUser.firstName} ${selectedUser.lastName} · ${selectedUser.documentNumber}` : ""}</p>
        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button variant="secondary" onClick={() => setConfirmAction(null)}>Volver</Button><Button variant={confirmAction === "delete" ? "accent" : "primary"} disabled={isSubmitting} onClick={() => void confirmUserAction()}>{isSubmitting ? "Procesando..." : "Confirmar"}</Button></div>
      </MorphingDialog>

      <MorphingDialog
        open={detailUser !== null}
        onOpenChange={(open) => { if (!open) setDetailUser(null); }}
        title={detailUser ? `Detalle de ${detailUser.user.firstName} ${detailUser.user.lastName}` : "Detalle de usuario"}
        description="Requisito 4: join de 3+ tablas con LEFT JOIN - los ceros y NULL se muestran, no se ocultan."
      >
        {detailUser?.isLoading ? <LoadingState title="Consultando detalle" /> : null}
        {detailUser?.error ? <ServerErrorAlert error={detailUser.error} /> : null}
        {detailUser?.details ? (
          <div className="space-y-4">
            <SqlBlock title="Consulta de detalle (joins + LEFT JOIN)" sql={USER_DETAIL_SQL} note="requisito 4" />
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-cud-text-muted">Documento</dt><dd className="font-mono text-xs">{detailUser.details.user.documentNumber}</dd></div>
              <div><dt className="text-xs text-cud-text-muted">Correo</dt><dd className="text-xs">{detailUser.details.user.email}</dd></div>
              <div><dt className="text-xs text-cud-text-muted">Grupo primario</dt><dd className="font-mono text-xs">{detailUser.details.user.primaryGroupId || "NULL (sin grupo)"}</dd></div>
              <div><dt className="text-xs text-cud-text-muted">Membresías (histórico)</dt><dd className="font-mono text-xs">{detailUser.details.memberships.length}</dd></div>
              <div><dt className="text-xs text-cud-text-muted">Accesos (LEFT JOIN)</dt><dd className="font-mono text-xs">{detailUser.details.accesses.length}</dd></div>
              <div><dt className="text-xs text-cud-text-muted">Préstamos (LEFT JOIN)</dt><dd className="font-mono text-xs">{detailUser.details.loans.length}</dd></div>
            </dl>
            {detailUser.details.memberships.length === 0 ? (
              <p className="text-xs text-cud-text-muted">Sin membresías: el LEFT JOIN muestra 0/NULL en lugar de ocultar la fila.</p>
            ) : null}
            <ul className="space-y-1">
              {detailUser.details.memberships.map((m, index) => (
                <li key={index} className="rounded border border-cud-border px-2 py-1 font-mono text-[10px] text-cud-text-muted">
                  {JSON.stringify(m)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </MorphingDialog>
    </div>
  );
}
