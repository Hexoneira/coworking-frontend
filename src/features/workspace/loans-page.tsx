"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
import { toAuthErrorView, type AuthErrorView } from "@/features/auth/errors";
import { apiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { WorkspaceMetricCard } from "./metric-card";
import { MorphingDialog } from "./morphing-dialog";
import { useWorkspaceSession } from "./workspace-session-provider";
import { getWorkspaceEnumLabel } from "./enum-label";
import { createStaffLoansQuery, filterLoansForBorrower } from "./loans-query";

type Loan = components["schemas"]["Loan"];
type ObjectItem = components["schemas"]["Object"];

interface LoanDialog {
  kind: "create" | "return";
  loan?: Loan;
}

export function LoansPage() {
  const { session } = useWorkspaceSession();
  const isGlobalAdmin = session.user.globalRole === "GLOBAL_ADMIN";
  const isStaff = isGlobalAdmin || ["SUPERVISOR", "AUDITOR"].includes(session.user.globalRole);
  const adminMembership = session.memberships.find((membership) => membership.groupRole === "GROUP_ADMIN" && membership.status === "ACTIVE");
  const activeMembership = session.memberships.find((membership) => membership.status === "ACTIVE");
  const [loans, setLoans] = useState<Loan[]>([]);
  const [objects, setObjects] = useState<ObjectItem[]>([]);
  const [error, setError] = useState<AuthErrorView | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [dialog, setDialog] = useState<LoanDialog | null>(null);
  const [objectId, setObjectId] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [outcome, setOutcome] = useState<"RETURNED" | "DAMAGED" | "LOST">("RETURNED");
  const [observations, setObservations] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [borrowerIdInput, setBorrowerIdInput] = useState("");
  const [borrowerIdFilter, setBorrowerIdFilter] = useState("");

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load(): Promise<void> {
      setIsLoading(true);
      setError(null);
      try {
        const signal = controller.signal;
        const loansPromise = isStaff
          ? apiClient.get("/loans", { query: createStaffLoansQuery(borrowerIdFilter), signal })
          : adminMembership
            ? apiClient.get("/loans", { query: { page: 1, pageSize: 100, ownerGroupId: adminMembership.groupId }, signal })
            : apiClient.get("/users/me/loans", { query: {}, signal });
        const [loanPage, objectPage] = await Promise.all([
          loansPromise,
          apiClient.get("/objects", { query: { page: 1, pageSize: 100 }, signal }),
        ]);
        if (!active) return;
        setLoans(isStaff ? filterLoansForBorrower(loanPage.items, borrowerIdFilter) : loanPage.items);
        setObjects(objectPage.items);
      } catch (caught) {
        if (active) setError(toAuthErrorView(caught));
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [adminMembership, attempt, borrowerIdFilter, isStaff]);

  const availableObjects = objects.filter((object) =>
    object.status === "AVAILABLE" &&
    (object.allowsExternalLoan || object.ownerGroupId === activeMembership?.groupId),
  );

  function canManageLoan(loan: Loan): boolean {
    return isGlobalAdmin || loan.ownerGroupId === adminMembership?.groupId;
  }

  function applyBorrowerFilter(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setBorrowerIdFilter(borrowerIdInput.trim());
  }

  function clearBorrowerFilter(): void {
    setBorrowerIdInput("");
    setBorrowerIdFilter("");
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!objectId || !dueAt) return;
    setIsSubmitting(true);
    try {
      await apiClient.post("/loans", {
        body: { objectId, dueAt: new Date(dueAt).toISOString() },
        idempotencyOperation: `create-loan:${objectId}:${dueAt}`,
      });
      toast.success("Préstamo creado");
      setDialog(null);
      setObjectId("");
      setDueAt("");
      reload();
    } catch (caught) {
      toast.error(toAuthErrorView(caught).description);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function submitReturn(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!dialog?.loan || !observations.trim()) return;
    setIsSubmitting(true);
    try {
      await apiClient.post("/loans/{loanId}/return", {
        params: { loanId: dialog.loan.id },
        body: { outcome, observations },
        idempotencyOperation: `return-loan:${dialog.loan.id}:${outcome}`,
      });
      toast.success("Devolución registrada");
      setDialog(null);
      setObservations("");
      reload();
    } catch (caught) {
      toast.error(toAuthErrorView(caught).description);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function cancelLoan(loan: Loan): Promise<void> {
    try {
      await apiClient.post("/loans/{loanId}/cancel", {
        params: { loanId: loan.id },
        idempotencyOperation: `cancel-loan:${loan.id}`,
      });
      toast.success("Préstamo anulado");
      reload();
    } catch (caught) {
      toast.error(toAuthErrorView(caught).description);
    }
  }

  if (isLoading) return <LoadingState title="Consultando préstamos" />;
  if (error) return <ErrorState title={error.title} description={error.description} code={error.code} onRetry={reload} />;

  const activeLoans = loans.filter((loan) => loan.status === "ACTIVE");
  const returnedLoans = loans.filter((loan) => loan.status === "RETURNED");
  const incidents = loans.filter((loan) => loan.status === "DAMAGED" || loan.status === "LOST");

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">OPERACIÓN · PRÉSTAMOS</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cud-text sm:text-4xl">Préstamos de recursos</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">Crea préstamos, confirma devoluciones y conserva el resultado de cada recurso.</p>
        </div>
        {activeMembership ? <Button onClick={() => setDialog({ kind: "create" })} disabled={availableObjects.length === 0}>Nuevo préstamo</Button> : null}
      </div>

      <section aria-label="Indicadores de préstamos" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <WorkspaceMetricCard label="Activos" value={activeLoans.length} />
        <WorkspaceMetricCard label="Devueltos" value={returnedLoans.length} />
        <WorkspaceMetricCard label="Con daño o pérdida" value={incidents.length} />
        <WorkspaceMetricCard label="Objetos disponibles" value={availableObjects.length} />
      </section>

      <p className="text-sm text-cud-text-muted">Límite operativo: {activeLoans.length} de 3 préstamos activos.</p>

      <section className="cud-card min-w-0 p-4 sm:p-6">
        <header className="mb-5"><h2 className="text-base font-semibold text-cud-text">{borrowerIdFilter ? "Préstamos abiertos del prestatario" : "Historial de préstamos"}</h2><p className="mt-1 text-xs text-cud-text-muted">Solo se muestran acciones permitidas para tu rol y grupo.</p></header>
        {isStaff ? (
          <form className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={applyBorrowerFilter}>
            <div className="w-full sm:max-w-sm">
              <Input
                label="ID del prestatario"
                value={borrowerIdInput}
                onChange={(event) => setBorrowerIdInput(event.target.value)}
                helperText="La consulta por prestatario muestra solo préstamos activos."
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">Consultar préstamos abiertos</Button>
              {borrowerIdFilter ? <Button type="button" variant="secondary" onClick={clearBorrowerFilter}>Limpiar</Button> : null}
            </div>
          </form>
        ) : null}
        {loans.length === 0 ? (
          <EmptyState
            title={borrowerIdFilter ? "Sin préstamos activos" : "Sin préstamos"}
            description={borrowerIdFilter ? `No hay préstamos abiertos para ${borrowerIdFilter}.` : "Cuando solicites un recurso disponible, aparecerá en este historial."}
          />
        ) : (
          <>
          <div className="space-y-3 md:hidden">
            {loans.map((loan) => (
              <article key={loan.id} className="rounded-md border border-cud-border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-medium text-cud-text">{loan.objectName}</h3>
                    <p className="mt-1 break-all font-mono text-xs text-cud-text-muted">{loan.id} · {loan.loanKind}</p>
                  </div>
                  <StatusBadge tone={loan.status === "RETURNED" ? "success" : loan.status === "ACTIVE" ? "warning" : "info"} label={getWorkspaceEnumLabel(loan.status)} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div><dt className="text-cud-text-muted">Persona</dt><dd className="mt-1 font-mono text-cud-text">{loan.borrowerId}</dd></div>
                  <div><dt className="text-cud-text-muted">Vence</dt><dd className="mt-1 text-cud-text">{new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", hourCycle: "h23" }).format(new Date(loan.dueAt))}</dd></div>
                </dl>
                {loan.status === "ACTIVE" && (canManageLoan(loan) || isGlobalAdmin) ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {canManageLoan(loan) ? <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "return", loan })}>Devolver</Button> : null}
                    {isGlobalAdmin ? <Button size="sm" variant="ghost" onClick={() => void cancelLoan(loan)}>Anular</Button> : null}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead><tr className="border-b border-cud-border font-mono text-[10px] uppercase text-cud-text-muted"><th className="px-2 py-3">Recurso</th><th className="px-2 py-3">Persona y grupo</th><th className="px-2 py-3">Vencimiento</th><th className="px-2 py-3">Estado</th><th className="px-2 py-3 text-right">Acciones</th></tr></thead>
              <tbody>{loans.map((loan) => (
                <tr key={loan.id} className="border-b border-cud-border/70 last:border-0">
                  <th scope="row" className="px-2 py-4"><span className="block font-medium">{loan.objectName}</span><span className="font-mono text-xs text-cud-text-muted">{loan.id} · {loan.loanKind}</span></th>
                  <td className="px-2 py-4"><span className="block font-mono text-xs">{loan.borrowerId}</span><span className="font-mono text-xs text-cud-text-muted">{loan.borrowerGroupId}</span></td>
                  <td className="px-2 py-4 text-xs">{new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", hourCycle: "h23" }).format(new Date(loan.dueAt))}</td>
                  <td className="px-2 py-4"><StatusBadge tone={loan.status === "RETURNED" ? "success" : loan.status === "ACTIVE" ? "warning" : "info"} label={getWorkspaceEnumLabel(loan.status)} /></td>
                  <td className="px-2 py-4"><div className="flex flex-wrap justify-end gap-2">
                    {loan.status === "ACTIVE" && canManageLoan(loan) ? <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "return", loan })}>Devolver</Button> : null}
                    {loan.status === "ACTIVE" && isGlobalAdmin ? <Button size="sm" variant="ghost" onClick={() => void cancelLoan(loan)}>Anular</Button> : null}
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          </>
        )}
      </section>

      <MorphingDialog
        open={dialog !== null}
        onOpenChange={(open) => { if (!open) setDialog(null); }}
        title={dialog?.kind === "create" ? "Nuevo préstamo" : "Confirmar devolución"}
        description={dialog?.kind === "create" ? "El recurso quedará marcado como prestado y se conservará su historial." : "Registra el estado físico del recurso y las observaciones de la devolución."}
      >
        {dialog?.kind === "create" ? (
          <form className="space-y-4" onSubmit={submitCreate}>
            <Input label="Recurso disponible" as="select" value={objectId} onChange={(event) => setObjectId(event.target.value)} required>
              <option value="">Selecciona un recurso</option>
              {availableObjects.map((object) => <option key={object.id} value={object.id}>{object.name} · {object.ownerGroupId}</option>)}
            </Input>
            <Input label="Fecha límite" type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} helperText="Debe ser posterior al momento actual y no superar siete días." required />
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button variant="secondary" onClick={() => setDialog(null)}>Cancelar</Button><Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Creando..." : "Crear préstamo"}</Button></div>
          </form>
        ) : dialog?.loan ? (
          <form className="space-y-4" onSubmit={submitReturn}>
            <Input label="Resultado" as="select" value={outcome} onChange={(event) => setOutcome(event.target.value as typeof outcome)}>
              <option value="RETURNED">Devuelto en buen estado</option>
              <option value="DAMAGED">Devuelto con daño</option>
              <option value="LOST">Reportado como perdido</option>
            </Input>
            <Input label="Observaciones" as="textarea" rows={4} value={observations} onChange={(event) => setObservations(event.target.value)} required />
            <p className="text-sm text-cud-text-muted">Un daño o pérdida crea automáticamente un incidente para revisión.</p>
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button variant="secondary" onClick={() => setDialog(null)}>Cancelar</Button><Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Registrando..." : "Confirmar devolución"}</Button></div>
          </form>
        ) : null}
      </MorphingDialog>
    </div>
  );
}
