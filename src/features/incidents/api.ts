import { apiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

export type Incident = components["schemas"]["Incident"];
export type IncidentType = components["schemas"]["IncidentType"];
export type IncidentStatus = components["schemas"]["IncidentStatus"];
type CreateIncidentRequest = components["schemas"]["CreateIncidentRequest"];
type CreateIncidentPayload = CreateIncidentRequest & { responsibleUserId: string };
type ActivateIncidentRequest = components["schemas"]["ActivateIncidentRequest"];
type SettleOrAnnulIncidentRequest = components["schemas"]["SettleOrAnnulIncidentRequest"];
type PaginatedResponse<T> = components["schemas"]["PaginatedResponse"] & { items: T[] };

export async function listIncidents(params?: {
  responsibleUserId?: string;
  type?: IncidentType;
  status?: IncidentStatus;
  active?: boolean;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResponse<Incident>> {
  return apiClient.get("/incidents", {
    query: {
      responsibleUserId: params?.responsibleUserId,
      type: params?.type,
      status: params?.status,
      active: params?.active,
      from: params?.from,
      to: params?.to,
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 20,
    },
  });
}

export async function createIncident(
  data: CreateIncidentPayload,
  idempotencyKey: string,
): Promise<Incident> {
  return apiClient.post("/incidents", { body: data, idempotencyKey });
}

export async function getIncident(incidentId: string): Promise<Incident> {
  return apiClient.get("/incidents/{incidentId}", { params: { incidentId } });
}

export async function activateIncident(
  incidentId: string,
  data: ActivateIncidentRequest,
  idempotencyKey: string,
): Promise<Incident> {
  return apiClient.post("/incidents/{incidentId}/activate", {
    params: { incidentId },
    body: data,
    idempotencyKey,
  });
}

export async function settleIncident(
  incidentId: string,
  data: SettleOrAnnulIncidentRequest,
  idempotencyKey: string,
): Promise<Incident> {
  return apiClient.post("/incidents/{incidentId}/settle", {
    params: { incidentId },
    body: data,
    idempotencyKey,
  });
}

export async function annulIncident(
  incidentId: string,
  data: SettleOrAnnulIncidentRequest,
  idempotencyKey: string,
): Promise<Incident> {
  return apiClient.post("/incidents/{incidentId}/annul", {
    params: { incidentId },
    body: data,
    idempotencyKey,
  });
}

export async function listMyIncidents(params?: {
  status?: IncidentStatus;
  active?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResponse<Incident>> {
  return apiClient.get("/users/me/incidents", {
    query: {
      status: params?.status,
      active: params?.active,
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 20,
    },
  });
}

export function generateIdempotencyKey(): string {
  return `idem_${crypto.randomUUID()}`;
}

export const INCIDENT_TYPES: { value: IncidentType; label: string }[] = [
  { value: "DELAY", label: "Retraso" },
  { value: "CONDUCT", label: "Conducta" },
  { value: "DAMAGE", label: "Daño" },
  { value: "LOSS", label: "Pérdida" },
  { value: "NOAUT", label: "Acceso no autorizado" },
];

export const INCIDENT_STATUSES: { value: IncidentStatus; label: string; tone: "success" | "warning" | "danger" | "info" }[] = [
  { value: "UNDER_REVIEW", label: "En revisión", tone: "warning" },
  { value: "ACTIVE", label: "Activa", tone: "danger" },
  { value: "SETTLED", label: "Saldada", tone: "success" },
  { value: "ANNULLED", label: "Anulada", tone: "info" },
];

export function getIncidentStatusLabel(status: IncidentStatus): string {
  return INCIDENT_STATUSES.find((item) => item.value === status)?.label ?? status;
}

export function getIncidentStatusTone(status: IncidentStatus): "success" | "warning" | "danger" | "info" {
  return INCIDENT_STATUSES.find((item) => item.value === status)?.tone ?? "info";
}

export function getIncidentTypeLabel(type: IncidentType): string {
  return INCIDENT_TYPES.find((item) => item.value === type)?.label ?? type;
}
