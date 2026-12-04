"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/shared/status-badge";
import { ServerErrorAlert } from "@/features/auth/components/server-error-alert";
import { toAuthErrorView, type AuthErrorView } from "@/features/auth/errors";
import { forceTransactionFailure, getUserDetails } from "@/lib/api/bd-requirements";
import { SqlBlock } from "./sql-block";

const TX_SQL = `-- Operación de negocio multi-tabla (ejecutada en UNA transacción):
BEGIN;
  DELETE FROM "Usuario" WHERE codigo = %(id)s;        -- paso 1
  -- ... más operaciones sobre otras tablas ...
  -- si cualquier paso falla -> ROLLBACK: ningún cambio persiste
COMMIT;  -- solo si todos los pasos triunfan`;

export function BdTransactionsPage() {
  const [targetUserId, setTargetUserId] = useState("U008");
  const [error, setError] = useState<AuthErrorView | null>(null);
  const [result, setResult] = useState<{ failed: boolean; detail: string; stillExists: boolean | null } | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  async function runForcedFailure(): Promise<void> {
    const id = targetUserId.trim();
    if (!id) return;
    setIsBusy(true);
    setError(null);
    setResult(null);
    try {
      await forceTransactionFailure("usuario", id);
      setResult({ failed: false, detail: "La operación terminó sin error (inesperado en la demo).", stillExists: null });
    } catch (caught) {
      const view = toAuthErrorView(caught);
      let stillExists: boolean | null = null;
      try {
        await getUserDetails(id);
        stillExists = true;
      } catch {
        stillExists = false;
      }
      setResult({
        failed: true,
        detail: view.description ?? "La transacción falló a la mitad.",
        stillExists,
      });
      toast.error("Fallo forzado: la transacción hizo ROLLBACK");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">PROYECTO BD · REQUISITO 9</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cud-text sm:text-4xl">Transacción con rollback</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">
          Operación que toca varias tablas dentro de una sola transacción. Se fuerza un fallo después del primer DELETE:
          la capa de datos hace ROLLBACK y se verifica con un SELECT que el registro sigue existiendo.
        </p>
      </div>

      <SqlBlock title="Esquema de la transacción" sql={TX_SQL} note="BEGIN / COMMIT / ROLLBACK" />

      <section className="cud-card p-4 sm:p-6" aria-labelledby="bd-tx-form">
        <h2 id="bd-tx-form" className="text-base font-semibold text-cud-text">Demostración de fallo a la mitad</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_auto]">
          <Input
            label="Usuario objetivo (DELETE + fallo forzado)"
            value={targetUserId}
            onChange={(event) => setTargetUserId(event.target.value)}
            helperText="Usa un usuario de prueba; nunca uno con datos reales."
          />
          <div className="flex items-end">
            <Button type="button" variant="accent" className="w-full sm:w-auto" onClick={() => void runForcedFailure()} disabled={isBusy || !targetUserId.trim()}>
              {isBusy ? "Ejecutando..." : "Ejecutar transacción con fallo forzado"}
            </Button>
          </div>
        </div>
      </section>

      {error ? <ServerErrorAlert error={error} /> : null}

      {result ? (
        <section className="cud-card p-4 sm:p-6" aria-label="Resultado de la transacción">
          <h2 className="text-base font-semibold text-cud-text">Resultado</h2>
          <div className="mt-4 space-y-3">
            <StatusBadge tone={result.failed ? "danger" : "success"} label={result.failed ? "Transacción con error → ROLLBACK" : "Transacción exitosa → COMMIT"} />
            <p className="text-sm text-cud-text">{result.detail}</p>
            {result.stillExists !== null ? (
              <p className="text-sm text-cud-text-muted">
                Verificación SELECT después del error: el usuario {targetUserId.trim()}{" "}
                <span className="font-semibold text-cud-text">{result.stillExists ? "SÍ existe" : "NO existe"}</span> →{" "}
                {result.stillExists ? "el ROLLBACK deshizo el DELETE: 0 filas finales afectadas." : "el cambio persistió."}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
