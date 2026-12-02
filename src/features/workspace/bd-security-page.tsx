"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/shared/status-badge";
import { ServerErrorAlert } from "@/features/auth/components/server-error-alert";
import { toAuthErrorView, type AuthErrorView } from "@/features/auth/errors";
import { searchUsers } from "@/lib/api/bd-requirements";
import { SqlBlock } from "./sql-block";

const VULNERABLE_SQL = `-- tests/security/test_sql_injection.py (demo aparte)
# VULNERABLE: concatenación de strings
sql = f"SELECT * FROM \\"Usuario\\" WHERE codigo = '{user_input}'"
# con user_input = "' OR '1'='1"  ->  SELECT * FROM "Usuario" WHERE codigo = '' OR '1'='1'
# devuelve TODOS los usuarios`;

const PREPARED_SQL = `-- Toda la app usa parámetros preparados (psycopg, prepare=True)
sql = 'SELECT * FROM "Usuario" WHERE codigo = %(codigo)s'
cur.execute(sql, {"codigo": user_input})  # con "' OR '1'='1" -> busca el literal, 0 filas`;

const DEMO_PAYLOAD = "' OR '1'='1";

export function BdSecurityPage() {
  const [payload, setPayload] = useState(DEMO_PAYLOAD);
  const [error, setError] = useState<AuthErrorView | null>(null);
  const [result, setResult] = useState<{ term: string; total: number } | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const data = await searchUsers(payload, 100);
      setResult({ term: payload, total: data.totalItems });
    } catch (caught) {
      setError(toAuthErrorView(caught));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">PROYECTO BD · REQUISITO 10</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cud-text sm:text-4xl">Inyección SQL</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">
          Todas las consultas de la aplicación usan sentencias preparadas. La demo aparte{" "}
          <span className="font-mono text-xs">tests/security/test_sql_injection.py</span> compara concatenado vs. preparado.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SqlBlock title="Vulnerable (concatenado) - solo en el archivo de demo" sql={VULNERABLE_SQL} note="no usado en la app" />
        <SqlBlock title="Usado en la app (preparada)" sql={PREPARED_SQL} note="%(codigo)s" />
      </div>

      <section className="cud-card p-4 sm:p-6" aria-labelledby="bd-injection-form">
        <h2 id="bd-injection-form" className="text-base font-semibold text-cud-text">Prueba en vivo con sentencia preparada</h2>
        <p className="mt-1 text-xs text-cud-text-muted">
          Escribe un payload de inyección: la app lo envía como parámetro, así que se busca como texto literal.
        </p>
        <form className="mt-5 grid gap-4 sm:grid-cols-[1fr_auto]" onSubmit={submit}>
          <Input label="Payload de prueba" value={payload} onChange={(event) => setPayload(event.target.value)} required />
          <div className="flex items-end">
            <Button type="submit" className="w-full sm:w-auto" disabled={isLoading}>
              {isLoading ? "Consultando..." : "Buscar con preparada"}
            </Button>
          </div>
        </form>
      </section>

      {error ? <ServerErrorAlert error={error} /> : null}

      {result ? (
        <section className="cud-card p-4 sm:p-6" aria-label="Resultado de la prueba de inyección">
          <h2 className="text-base font-semibold text-cud-text">Resultado</h2>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <StatusBadge tone={result.total === 0 ? "success" : "warning"} label={result.total === 0 ? "Payload inerte" : `${result.total} coincidencia(s) literal(es)`} />
            <p className="text-sm text-cud-text">
              El término <span className="font-mono text-xs">{result.term}</span> se buscó como dato, no como código:{" "}
              {result.total === 0
                ? "0 filas devueltas. Con concatenación habría devuelto toda la tabla."
                : `${result.total} fila(s) cuyo texto contiene literalmente el payload.`}
            </p>
          </div>
        </section>
      ) : null}
    </div>
  );
}
