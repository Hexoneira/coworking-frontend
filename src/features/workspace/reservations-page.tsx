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

type Reservation = components["schemas"]["Reservation"];
type AvailabilityItem = components["schemas"]["AvailabilityItem"];

export function ReservationsPage() {
  const { session } = useWorkspaceSession();
  const isGlobalAdmin = session.user.globalRole === "GLOBAL_ADMIN";
  const canViewAll = ["GLOBAL_ADMIN", "SUPERVISOR", "AUDITOR"].includes(session.user.globalRole);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [availability, setAvailability] = useState<AvailabilityItem[]>([]);
  const [error, setError] = useState<AuthErrorView | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [attendeeCount, setAttendeeCount] = useState(1);
  const [reason, setReason] = useState("");
  const [selectedSpace, setSelectedSpace] = useState<AvailabilityItem | null>(null);
  const [reviewing, setReviewing] = useState<Reservation | null>(null);
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load(): Promise<void> {
      setIsLoading(true);
      setError(null);
      try {
        const response = canViewAll
          ? await apiClient.get("/reservations", { query: { page: 1, pageSize: 100 }, signal: controller.signal })
          : await apiClient.get("/users/me/reservations", { query: {}, signal: controller.signal });
        if (active) setReservations(response.items);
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
  }, [attempt, canViewAll]);

  async function checkAvailability(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!startsAt || !endsAt) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const response = await apiClient.get("/spaces/availability", {
        query: { startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString() },
      });
      setAvailability(response.items);
      setSelectedSpace(null);
    } catch (caught) {
      setError(toAuthErrorView(caught));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function createReservation(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!selectedSpace || !reason.trim()) return;
    setIsSubmitting(true);
    try {
      await apiClient.post("/reservations", {
        body: {
          spaceId: selectedSpace.spaceId,
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          attendeeCount,
          reason,
        },
        idempotencyOperation: `create-reservation:${selectedSpace.spaceId}:${startsAt}:${endsAt}`,
      });
      toast.success("Reserva creada y pendiente de revisión");
      setSelectedSpace(null);
      setReason("");
      setAvailability([]);
      reload();
    } catch (caught) {
      toast.error(toAuthErrorView(caught).description);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function reviewReservation(decision: "APPROVE" | "REJECT"): Promise<void> {
    if (!reviewing || !notes.trim()) return;
    setIsSubmitting(true);
    try {
      await apiClient.post("/reservations/{reservationId}/review", {
        params: { reservationId: reviewing.id },
        body: { decision, notes },
        idempotencyOperation: `review-reservation:${reviewing.id}:${decision}`,
      });
      toast.success(decision === "APPROVE" ? "Reserva confirmada" : "Reserva rechazada");
      setReviewing(null);
      setNotes("");
      reload();
    } catch (caught) {
      toast.error(toAuthErrorView(caught).description);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function cancelReservation(reservation: Reservation): Promise<void> {
    try {
      await apiClient.post("/reservations/{reservationId}/cancel", {
        params: { reservationId: reservation.id },
        idempotencyOperation: `cancel-reservation:${reservation.id}`,
      });
      toast.success("Reserva cancelada");
      reload();
    } catch (caught) {
      toast.error(toAuthErrorView(caught).description);
    }
  }

  if (isLoading) return <LoadingState title="Consultando reservas" />;
  if (error) return <ErrorState title={error.title} description={error.description} code={error.code} onRetry={reload} />;

  const pending = reservations.filter((reservation) => reservation.status === "PENDING").length;
  const confirmed = reservations.filter((reservation) => reservation.status === "CONFIRMED" || reservation.status === "APPROVED").length;
  const rejected = reservations.filter((reservation) => reservation.status === "REJECTED").length;

  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">OPERACIÓN · RESERVAS</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cud-text sm:text-4xl">Reservas de espacios</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">Consulta disponibilidad, solicita un espacio y revisa cada solicitud con trazabilidad.</p>
      </div>

      <section aria-label="Indicadores de reservas" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <WorkspaceMetricCard label="Pendientes" value={pending} />
        <WorkspaceMetricCard label="Confirmadas" value={confirmed} />
        <WorkspaceMetricCard label="Rechazadas" value={rejected} />
        <WorkspaceMetricCard label="Total visible" value={reservations.length} />
      </section>

      <section className="cud-card p-4 sm:p-6" aria-labelledby="availability-title">
        <h2 id="availability-title" className="text-base font-semibold text-cud-text">Consultar disponibilidad</h2>
        <form className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3" onSubmit={checkAvailability}>
          <Input label="Inicio" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required />
          <Input label="Fin" type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} required />
          <div className="flex items-end"><Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? "Consultando..." : "Ver disponibilidad"}</Button></div>
        </form>
        {availability.length > 0 ? (
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {availability.map((item) => (
              <li key={item.spaceId} className="rounded-md border border-cud-border p-4">
                <div className="flex items-start justify-between gap-3"><div><p className="font-medium">{item.name}</p><p className="font-mono text-xs text-cud-text-muted">{item.spaceId}</p></div><StatusBadge tone={item.available ? "success" : "warning"} label={item.available ? "Disponible" : item.reason ?? "No disponible"} /></div>
                {item.available ? <Button size="sm" variant="secondary" className="mt-3" onClick={() => setSelectedSpace(item)}>Reservar este espacio</Button> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {selectedSpace ? (
        <section className="cud-card p-4 sm:p-6" aria-labelledby="create-reservation-title">
          <h2 id="create-reservation-title" className="text-base font-semibold text-cud-text">Solicitar {selectedSpace.name}</h2>
          <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={createReservation}>
            <Input label="Asistentes" type="number" min={1} value={attendeeCount} onChange={(event) => setAttendeeCount(Number(event.target.value))} required />
            <Input label="Motivo" value={reason} onChange={(event) => setReason(event.target.value)} required />
            <div className="flex gap-3 sm:col-span-2 sm:justify-end"><Button variant="secondary" onClick={() => setSelectedSpace(null)}>Cancelar</Button><Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Creando..." : "Crear reserva"}</Button></div>
          </form>
        </section>
      ) : null}

      <section className="cud-card min-w-0 p-4 sm:p-6">
        <header className="mb-5"><h2 className="text-base font-semibold text-cud-text">Solicitudes registradas</h2><p className="mt-1 text-xs text-cud-text-muted">Las reservas nuevas quedan pendientes hasta su revisión.</p></header>
        {reservations.length === 0 ? <EmptyState title="Sin reservas" description="Consulta disponibilidad y crea tu primera solicitud." /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead><tr className="border-b border-cud-border font-mono text-[10px] uppercase text-cud-text-muted"><th className="px-2 py-3">Espacio</th><th className="px-2 py-3">Intervalo</th><th className="px-2 py-3">Motivo</th><th className="px-2 py-3">Estado</th><th className="px-2 py-3 text-right">Acciones</th></tr></thead>
              <tbody>{reservations.map((reservation) => (
                <tr key={reservation.id} className="border-b border-cud-border/70 last:border-0">
                  <th scope="row" className="px-2 py-4"><span className="block font-medium">{reservation.spaceId}</span><span className="font-mono text-xs text-cud-text-muted">{reservation.id} · {reservation.attendeeCount} personas</span></th>
                  <td className="px-2 py-4 text-xs">{new Intl.DateTimeFormat("es-CO", { dateStyle: "short", timeStyle: "short", hourCycle: "h23" }).format(new Date(reservation.startsAt))}<br />{new Intl.DateTimeFormat("es-CO", { timeStyle: "short", hourCycle: "h23" }).format(new Date(reservation.endsAt))}</td>
                  <td className="max-w-[240px] px-2 py-4 text-xs">{reservation.reason}</td>
                  <td className="px-2 py-4"><StatusBadge tone={reservation.status === "CONFIRMED" || reservation.status === "APPROVED" ? "success" : reservation.status === "PENDING" ? "warning" : "info"} label={getWorkspaceEnumLabel(reservation.status)} /></td>
                  <td className="px-2 py-4"><div className="flex flex-wrap justify-end gap-2">
                    {isGlobalAdmin && reservation.status === "PENDING" ? <Button size="sm" variant="secondary" onClick={() => setReviewing(reservation)}>Revisar</Button> : null}
                    {reservation.status !== "CANCELLED" && reservation.status !== "REJECTED" && (isGlobalAdmin || reservation.requesterId === session.user.id) ? <Button size="sm" variant="ghost" onClick={() => void cancelReservation(reservation)}>Cancelar</Button> : null}
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      <MorphingDialog
        open={reviewing !== null}
        onOpenChange={(open) => { if (!open) setReviewing(null); }}
        title="Revisar reserva"
        description="Aprueba para confirmar el uso del espacio o rechaza la solicitud con una explicación."
      >
        {reviewing ? (
          <div className="space-y-4">
            <p className="text-sm text-cud-text-muted">{reviewing.spaceId} · {reviewing.reason}</p>
            <Input label="Notas de revisión" as="textarea" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} required />
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button variant="secondary" onClick={() => setReviewing(null)}>Volver</Button><Button variant="ghost" disabled={isSubmitting} onClick={() => void reviewReservation("REJECT")}>Rechazar</Button><Button disabled={isSubmitting} onClick={() => void reviewReservation("APPROVE")}>Aprobar</Button></div>
          </div>
        ) : null}
      </MorphingDialog>
    </div>
  );
}
