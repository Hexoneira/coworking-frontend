"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, LoadingState } from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
import { ServerErrorAlert } from "@/features/auth/components/server-error-alert";
import { toAuthErrorView, type AuthErrorView } from "@/features/auth/errors";
import { searchUsers, type BdPaginatedUsers } from "@/lib/api/bd-requirements";
import { SqlBlock } from "./sql-block";

const SEARCH_SQL = `SELECT *
FROM "Usuario"
WHERE lower(nombres) LIKE %(q)s
   OR lower(apellidos) LIKE %(q)s
   OR lower(correo) LIKE %(q)s
   OR lower(codigo) LIKE %(q)s
ORDER BY lower(nombres), lower(apellidos), codigo  -- desempate: codigo`;

export function BdSearchPage() {
  const [term, setTerm] = useState("");
  const [result, setResult] = useState<BdPaginatedUsers | null>(null);
  const [error, setError] = useState<AuthErrorView | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const data = await searchUsers(term.trim(), 50);
      setResult(data);
    } catch (caught) {
      setError(toAuthErrorView(caught));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">PROYECTO BD · REQUISITO 2</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cud-text sm:text-4xl">Búsqueda con parámetros</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">
          El término se envía como parámetro preparado (%(q)s) en el WHERE; el ORDER BY ordena por nombre y usa el código como criterio de desempate.
        </p>
      </div>

      <SqlBlock title="Consulta ejecutada (sentencia preparada)" sql={SEARCH_SQL} note="%(q)s = parámetro" />

      <section className="cud-card p-4 sm:p-6" aria-labelledby="bd-search-form">
        <h2 id="bd-search-form" className="text-base font-semibold text-cud-text">Buscar en usuarios</h2>
        <form className="mt-5 grid gap-4 sm:grid-cols-[1fr_auto]" onSubmit={submit}>
          <Input
            label="Término de búsqueda"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Nombre, apellido, correo o código"
            required
          />
          <div className="flex items-end">
            <Button type="submit" className="w-full sm:w-auto" disabled={isLoading}>
              {isLoading ? "Buscando..." : "Buscar"}
            </Button>
          </div>
        </form>
      </section>

      {error ? <ServerErrorAlert error={error} /> : null}
      {isLoading ? <LoadingState title="Ejecutando consulta" description="La base de datos filtra y ordena los resultados." /> : null}

      {!isLoading && result ? (
        result.items.length === 0 ? (
          <EmptyState title="Sin resultados" description={`Ningún usuario coincide con "${term.trim()}". Prueba con otro término.`} />
        ) : (
          <section className="cud-card overflow-x-auto p-4 sm:p-6" aria-label="Resultados de búsqueda">
            <header className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-cud-text">Resultados</h2>
              <StatusBadge tone="info" label={`${result.totalItems} coincidencias`} />
            </header>
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-cud-border font-mono text-[10px] uppercase text-cud-text-muted">
                  <th className="px-2 py-3">Usuario</th>
                  <th className="px-2 py-3">Documento</th>
                  <th className="px-2 py-3">Correo</th>
                  <th className="px-2 py-3">Rol</th>
                  <th className="px-2 py-3">Estado</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((user) => (
                  <tr key={user.id} className="border-b border-cud-border/70 last:border-0">
                    <th scope="row" className="px-2 py-4 font-medium">{user.firstName} {user.lastName}</th>
                    <td className="px-2 py-4 font-mono text-xs">{user.documentNumber}</td>
                    <td className="px-2 py-4 text-xs">{user.email}</td>
                    <td className="px-2 py-4 font-mono text-xs">{user.globalRole}</td>
                    <td className="px-2 py-4">
                      <StatusBadge tone={user.active ? "success" : "danger"} label={user.active ? "Activa" : "Inactiva"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )
      ) : null}
    </div>
  );
}
