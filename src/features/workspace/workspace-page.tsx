"use client";

import { useMemo, useState } from "react";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useDemoAction } from "./use-demo-action";
import { WorkspaceRow } from "./workspace-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MorphingDialog } from "./morphing-dialog";
import {
  WORKSPACE_PAGES,
  type DemoRow,
  type WorkspaceSection,
} from "./demo-data";
import { isWorkspaceAdministrator } from "./routing";
import { useWorkspaceSession } from "./workspace-session-provider";

function MetricCard({
  label,
  value,
  note,
}: Readonly<{ label: string; value: string; note?: string }>) {
  return (
    <article className="cud-card min-w-0 p-4 sm:p-5">
      <p className="text-xs text-cud-text-muted">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-cud-text">
        {value}
      </p>
      {note ? (
        <p className="mt-1 font-mono text-[10px] text-cud-text-muted">{note}</p>
      ) : null}
    </article>
  );
}

export function WorkspacePage({
  section,
}: Readonly<{ section: WorkspaceSection }>) {
  const router = useRouter();
  const { session } = useWorkspaceSession();
  const isAdministrator = isWorkspaceAdministrator(session);
  const page = WORKSPACE_PAGES[section];
  const [query, setQuery] = useState("");
  const { dialog, setDialog, close, submit } = useDemoAction<{
    title: string;
    description: string;
    fields?: string[];
  }>();

  const rows = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("es");
    if (!normalizedQuery) return page.rows;
    return page.rows.filter((row) =>
      `${row.id} ${row.primary} ${row.secondary} ${row.details}`
        .toLocaleLowerCase("es")
        .includes(normalizedQuery),
    );
  }, [page.rows, query]);

  useEffect(() => {
    if (!isAdministrator) router.replace("/carnet");
  }, [isAdministrator, router]);

  function showActionDialog() {
    setDialog({
      title: page.actionLabel,
      description:
        "Esta interacción es una demostración visual. No se envían ni guardan datos.",
      fields: page.actionFields,
    });
  }

  function showRowDialog(row: DemoRow) {
    setDialog({ title: row.primary, description: row.details });
  }

  if (!isAdministrator) {
    return (
      <p role="status" aria-live="polite" className="text-sm text-cud-text-muted">
        Abriendo tu carnet…
      </p>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">
            {page.eyebrow}
          </p>
          <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-tight text-cud-text sm:text-4xl">
            {page.title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">
            {page.description}
          </p>
        </div>
        <Button onClick={showActionDialog} className="w-full shrink-0 sm:w-auto">
          <span aria-hidden="true">+</span>
          {page.actionLabel}
        </Button>
      </div>

      <div
        className="flex items-start gap-3 border-l-2 border-cud-accent bg-cud-surface-muted/60 px-4 py-3 text-sm"
        role="note"
      >
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wide text-cud-accent">
          Demo
        </span>
        <p className="leading-5 text-cud-text-muted">
          Datos ilustrativos tomados de las referencias. Las acciones no se
          persisten ni se envían al backend.
        </p>
      </div>

      <section
        aria-label="Indicadores ilustrativos"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        {page.metrics.map((metric) => (
          <MetricCard key={metric.label} {...metric} />
        ))}
      </section>

      <section className="cud-card min-w-0 p-4 sm:p-6">
        <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-cud-text">
              {page.tableTitle}
            </h2>
            <p className="mt-1 text-xs leading-5 text-cud-text-muted">
              {page.tableDescription}
            </p>
          </div>
          <div className="w-full sm:max-w-[280px]">
            <Input
              label={`Buscar en ${page.tableTitle}`}
              placeholder="Buscar por nombre o código"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </header>

        {page.notice ? (
          <p className="mb-4 border border-cud-warning/40 bg-cud-warning-bg px-4 py-3 text-sm leading-5 text-cud-warning">
            {page.notice}
          </p>
        ) : null}

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-cud-border font-mono text-[10px] uppercase tracking-wide text-cud-text-muted">
                <th scope="col" className="px-2 py-3 font-medium">Registro</th>
                <th scope="col" className="px-2 py-3 font-medium">Referencia</th>
                <th scope="col" className="px-2 py-3 font-medium">Estado</th>
                <th scope="col" className="px-2 py-3 text-right font-medium">Acción</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <WorkspaceRow key={row.id} row={row} onAction={showRowDialog} layout="table" />
              ))}
            </tbody>
          </table>
        </div>

        <ul className="divide-y divide-cud-border md:hidden">
          {rows.map((row) => (
            <WorkspaceRow key={row.id} row={row} onAction={showRowDialog} layout="list" />
          ))}
          {rows.length === 0 ? (
            <li className="py-8 text-center text-sm text-cud-text-muted">
              No hay registros que coincidan con la búsqueda.
            </li>
          ) : null}
        </ul>
      </section>

      <MorphingDialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        title={dialog?.title ?? ""}
        description={dialog?.description}
      >
        {dialog?.fields ? (
          <form className="space-y-4" onSubmit={submit}>
            {dialog.fields.map((field) => (
              <Input key={field} label={field} required />
            ))}
            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
              <Button
                variant="secondary"
                className="w-full sm:w-auto"
                onClick={close}
              >
                Cancelar
              </Button>
              <Button type="submit" className="w-full sm:w-auto">
                Probar interacción
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex justify-end">
            <Button onClick={close}>Cerrar</Button>
          </div>
        )}
      </MorphingDialog>
    </div>
  );
}
