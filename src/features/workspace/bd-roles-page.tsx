"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/shared/status-badge";
import { ServerErrorAlert } from "@/features/auth/components/server-error-alert";
import { toAuthErrorView, type AuthErrorView } from "@/features/auth/errors";
import { deleteUser, getUserDetails, setDbRole, type BdUserDetails } from "@/lib/api/bd-requirements";
import { SqlBlock } from "./sql-block";

const ROLES_SQL = `-- vistas_permisos_coworking.sql
CREATE ROLE rol_consulta  NOLOGIN;   -- solo lectura
CREATE ROLE rol_operacion NOLOGIN;   -- escritura

GRANT SELECT ON ALL TABLES IN SCHEMA public TO rol_consulta;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO rol_operacion;

-- La app se conecta con un usuario fijo por rol:
--   SET ROLE rol_consulta;  -> INSERT/UPDATE/DELETE => ERROR: permission denied
--   SET ROLE rol_operacion; -> permitido`;

type DbRole = "rol_consulta" | "rol_operacion";

export function BdRolesPage() {
  const [role, setRole] = useState<DbRole>("rol_consulta");
  const [targetUserId, setTargetUserId] = useState("U009");
  const [error, setError] = useState<AuthErrorView | null>(null);
  const [probe, setProbe] = useState<{ attempted: string; accepted: boolean; detail: string; stillExists?: boolean } | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [details, setDetails] = useState<BdUserDetails | null>(null);

  async function applyRole(next: DbRole): Promise<void> {
    setRole(next);
    setError(null);
    try {
      await setDbRole(next);
      toast.success(`Rol de base de datos seleccionado: ${next}`);
    } catch (caught) {
      setError(toAuthErrorView(caught));
    }
  }

  async function attemptWrite(): Promise<void> {
    setIsBusy(true);
    setError(null);
    setProbe(null);
    try {
      if (role === "rol_consulta") {
        try {
          await deleteUser(targetUserId.trim());
          setProbe({ attempted: `DELETE FROM "Usuario" WHERE codigo = '${targetUserId}'`, accepted: true, detail: "La base aceptó la escritura (rol_operacion activo)." });
        } catch (caught) {
          const view = toAuthErrorView(caught);
          setProbe({
            attempted: `DELETE FROM "Usuario" WHERE codigo = '${targetUserId}'`,
            accepted: false,
            detail: view.description ?? "La base de datos rechazó la escritura.",
          });
        }
      } else {
        const result = await deleteUser(targetUserId.trim());
        setProbe({ attempted: `DELETE FROM "Usuario" WHERE codigo = '${targetUserId}'`, accepted: true, detail: `Escritura aceptada. 1 fila afectada (${result.id}).` });
      }
      try {
        const after = await getUserDetails(targetUserId.trim());
        setDetails(after);
        setProbe((prev) => (prev ? { ...prev, stillExists: true } : prev));
      } catch {
        setDetails(null);
        setProbe((prev) => (prev ? { ...prev, stillExists: false } : prev));
      }
    } catch (caught) {
      setError(toAuthErrorView(caught));
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">PROYECTO BD · REQUISITO 7</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cud-text sm:text-4xl">Roles de base de datos</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">
          Dos roles fijos del esquema: <span className="font-mono text-xs">rol_consulta</span> (solo SELECT) y{" "}
          <span className="font-mono text-xs">rol_operacion</span> (SELECT + INSERT/UPDATE/DELETE). La base misma rechaza las escrituras del rol de consulta.
        </p>
      </div>

      <SqlBlock title="Definición de roles y permisos" sql={ROLES_SQL} note="vistas_permisos_coworking.sql" />

      <section className="cud-card p-4 sm:p-6" aria-labelledby="bd-role-picker">
        <h2 id="bd-role-picker" className="text-base font-semibold text-cud-text">Rol activo de la conexión</h2>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Seleccionar rol de base de datos">
          {(["rol_consulta", "rol_operacion"] as const).map((item) => (
            <Button key={item} type="button" variant={role === item ? "primary" : "secondary"} aria-pressed={role === item} onClick={() => void applyRole(item)}>
              {item}
            </Button>
          ))}
          <StatusBadge tone={role === "rol_consulta" ? "info" : "success"} label={role === "rol_consulta" ? "Solo lectura" : "Lectura + escritura"} />
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-[1fr_auto]">
          <Input
            label="Usuario objetivo de la prueba de escritura"
            value={targetUserId}
            onChange={(event) => setTargetUserId(event.target.value)}
            helperText="Se intentará un DELETE real; si el rol es de consulta, la base lo rechaza."
          />
          <div className="flex items-end">
            <Button type="button" variant="accent" className="w-full sm:w-auto" onClick={() => void attemptWrite()} disabled={isBusy || !targetUserId.trim()}>
              {isBusy ? "Probando..." : "Intentar escritura (DELETE)"}
            </Button>
          </div>
        </div>
      </section>

      {error ? <ServerErrorAlert error={error} /> : null}

      {probe ? (
        <section className="cud-card p-4 sm:p-6" aria-label="Resultado de la prueba de escritura">
          <h2 className="text-base font-semibold text-cud-text">Resultado de la prueba</h2>
          <div className="mt-4 space-y-3">
            <p className="font-mono text-xs text-cud-text-muted">{probe.attempted}</p>
            <StatusBadge tone={probe.accepted ? "success" : "danger"} label={probe.accepted ? "Escritura aceptada por la base" : "Escritura rechazada por la base"} />
            <p className="text-sm text-cud-text">{probe.detail}</p>
            {probe.stillExists !== undefined ? (
              <p className="text-sm text-cud-text-muted">
                Verificación posterior (SELECT): el usuario {probe.stillExists ? "SÍ existe todavía" : "ya no existe"} →{" "}
                {probe.accepted ? "la escritura se aplicó (COMMIT)." : "la transacción no aplicó cambios (la base negó el permiso)."}
              </p>
            ) : null}
            {details ? (
              <p className="font-mono text-[10px] text-cud-text-muted">
                Detalle leído: {details.user.firstName} {details.user.lastName} · membresías {details.memberships.length} · accesos {details.accesses.length} · préstamos {details.loans.length}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
