import {
  createIncidentRecord,
  getActiveSanctionsForUser,
  getIncidentRecord,
  getActiveSanctions,
  hasActiveNoautSanction,
  listIncidentRecords,
  saveIncidentRecord,
  resetIncidentMockState,
  type Incident,
  type IncidentType,
  type ResponsibilityBasis,
  type NewIncident,
} from "./incident-store";
import { readMockIdempotency, writeMockIdempotency } from "./mock-idempotency";
import {
  handleMockError,
  isGlobalAdmin,
  isStaff,
  jsonNoStore,
  paginate,
  parseBody,
  problem,
  requireMockActor,
  type MockActor,
  type MockRoute,
} from "./mock-utils";

type IncidentRoute = MockRoute;

function isReceptionist(actor: MockActor): boolean {
  return actor.user.globalRole === "RECEPTIONIST";
}

function canCreateIncident(actor: MockActor): boolean {
  return (
    actor.user.globalRole === "MEMBER" ||
    actor.user.globalRole === "GROUP_ADMIN" ||
    isReceptionist(actor) ||
    isGlobalAdmin(actor)
  );
}

function canViewIncident(actor: MockActor, incident: Incident): boolean {
  if (isGlobalAdmin(actor) || isStaff(actor)) return true;
  if (incident.responsibleUserId === actor.user.id) return true;
  if (incident.relatedLoanId || incident.relatedInvitationId || incident.objectId) {
    return false;
  }
  return false;
}

export async function handleIncidentMock(params: {
  request: Request;
  route: IncidentRoute;
  requestId: string;
}): Promise<Response> {
  const { request, route, requestId } = params;
  const instance = `/api/v1${route.path}`;
  const actor = requireMockActor(request, route, requestId);
  if (actor instanceof Response) return actor;

  const url = new URL(request.url);
  const idempotencyKey = request.headers.get("idempotency-key");

  try {
    if (route.path === "/incidents" && route.method === "GET") {
      const allIncidents = listIncidentRecords();
      let filtered = allIncidents;

      if (!isGlobalAdmin(actor) && !isStaff(actor)) {
        filtered = allIncidents.filter(
          (incident) => incident.responsibleUserId === actor.user.id,
        );
      }

      const responsibleUserId = url.searchParams.get("responsibleUserId");
      if (responsibleUserId) {
        if (!isGlobalAdmin(actor) && !isStaff(actor) && responsibleUserId !== actor.user.id) {
          return problem(403, "PERMISSION_DENIED", "Solo puedes filtrar tus propios incidentes", instance, requestId);
        }
        filtered = filtered.filter((incident) => incident.responsibleUserId === responsibleUserId);
      }

      const type = url.searchParams.get("type") as Incident["type"] | null;
      if (type) filtered = filtered.filter((incident) => incident.type === type);

      const status = url.searchParams.get("status") as Incident["status"] | null;
      if (status) filtered = filtered.filter((incident) => incident.status === status);

      const active = url.searchParams.get("active");
      if (active === "true") {
        const now = new Date();
        filtered = filtered.filter(
          (incident) =>
            incident.status === "ACTIVE" &&
            (incident.sanctionEndsAt === null || new Date(incident.sanctionEndsAt) > now),
        );
      }

      const from = url.searchParams.get("from");
      if (from) {
        const fromDate = new Date(from);
        filtered = filtered.filter((incident) => new Date(incident.occurredAt) >= fromDate);
      }

      const to = url.searchParams.get("to");
      if (to) {
        const toDate = new Date(to);
        filtered = filtered.filter((incident) => new Date(incident.occurredAt) <= toDate);
      }

      filtered.sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

      return jsonNoStore(paginate(filtered, url), 200, requestId);
    }

    if (route.path === "/incidents" && route.method === "POST") {
      if (!canCreateIncident(actor)) {
        return problem(403, "PERMISSION_DENIED", "No tienes permiso para registrar incidentes", instance, requestId);
      }

      const body = await parseBody(request);

      const existing = readMockIdempotency({
        actorId: actor.user.id,
        operation: "createIncident",
        key: idempotencyKey,
        body,
      });
      if (existing) {
        return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      }

      const type = body.type as IncidentType;
      const description = body.description as string;
      const occurredAt = body.occurredAt as string;
      const relatedLoanId = body.relatedLoanId as string | null | undefined;
      const relatedInvitationId = body.relatedInvitationId as string | null | undefined;
      const objectId = body.objectId as string | null | undefined;
      const spaceId = body.spaceId as string | null | undefined;

      if (!type || !description || !occurredAt) {
        return problem(400, "VALIDATION_ERROR", "Faltan campos obligatorios: type, description, occurredAt", instance, requestId);
      }

      let responsibleUserId: string | null = null;
      let responsibilityBasis: ResponsibilityBasis = "DIRECT";

      if (relatedInvitationId) {
        responsibleUserId = actor.user.id;
        responsibilityBasis = "HOST";
      } else if (relatedLoanId) {
        responsibleUserId = actor.user.id;
        responsibilityBasis = "DIRECT";
      } else {
        responsibleUserId = (body.responsibleUserId as string | null) ?? actor.user.id;
        responsibilityBasis = "DIRECT";
      }

      if (!responsibleUserId) {
        return problem(422, "VALIDATION_ERROR", "No se pudo determinar el responsable", instance, requestId);
      }

      const newIncident: NewIncident = {
        type,
        description,
        occurredAt,
        responsibleUserId,
        responsibilityBasis,
        relatedLoanId: relatedLoanId ?? null,
        relatedInvitationId: relatedInvitationId ?? null,
        objectId: objectId ?? null,
        spaceId: spaceId ?? null,
      };

      const incident = createIncidentRecord(newIncident);

      writeMockIdempotency({
        actorId: actor.user.id,
        operation: "createIncident",
        key: idempotencyKey!,
        requestBody: body,
        body: incident,
        status: 201,
      });

      return jsonNoStore(incident, 201, requestId);
    }

    if (route.path === "/incidents/{incidentId}" && route.method === "GET") {
      const incidentId = route.params.incidentId ?? "";
      const incident = getIncidentRecord(incidentId);
      if (!incident) return problem(404, "NOT_FOUND", "Incidente no encontrado", instance, requestId);

      if (!canViewIncident(actor, incident)) {
        return problem(403, "PERMISSION_DENIED", "No eres el involucrado ni staff con alcance", instance, requestId);
      }

      return jsonNoStore(incident, 200, requestId);
    }

    if (route.path === "/incidents/{incidentId}/activate" && route.method === "POST") {
      if (!isGlobalAdmin(actor)) {
        return problem(403, "PERMISSION_DENIED", "Solo administración global puede activar amonestaciones", instance, requestId);
      }

      const incidentId = route.params.incidentId ?? "";
      const incident = getIncidentRecord(incidentId);
      if (!incident) return problem(404, "NOT_FOUND", "Incidente no encontrado", instance, requestId);

      if (incident.status === "ACTIVE") {
        return problem(409, "INVALID_INCIDENT_STATE", "El incidente ya tiene una amonestación activa", instance, requestId);
      }

      if (incident.status !== "UNDER_REVIEW") {
        return problem(409, "INVALID_INCIDENT_STATE", "Solo incidentes en revisión pueden activarse", instance, requestId);
      }

      const body = await parseBody(request);
      const sanctionEndsAt = body.sanctionEndsAt as string | null | undefined;
      const notes = body.notes as string;

      if (!notes?.trim()) {
        return problem(400, "VALIDATION_ERROR", "Las notas son obligatorias", instance, requestId);
      }

      if (sanctionEndsAt !== null && sanctionEndsAt !== undefined) {
        const endDate = new Date(sanctionEndsAt);
        const now = new Date();
        if (endDate <= now) {
          return problem(422, "VALIDATION_ERROR", "sanctionEndsAt debe ser futuro o nulo para sanción indefinida", instance, requestId);
        }
      }

      const updated: Incident = {
        ...incident,
        status: "ACTIVE",
        sanctionEndsAt: sanctionEndsAt ?? null,
      };

      saveIncidentRecord(updated);

      return jsonNoStore(updated, 200, requestId);
    }

    if (route.path === "/incidents/{incidentId}/settle" && route.method === "POST") {
      if (!isGlobalAdmin(actor)) {
        return problem(403, "PERMISSION_DENIED", "Solo administración global puede saldar amonestaciones", instance, requestId);
      }

      const incidentId = route.params.incidentId ?? "";
      const incident = getIncidentRecord(incidentId);
      if (!incident) return problem(404, "NOT_FOUND", "Incidente no encontrado", instance, requestId);

      if (incident.status !== "ACTIVE") {
        return problem(409, "INVALID_INCIDENT_STATE", "El incidente no tiene una amonestación activa", instance, requestId);
      }

      const body = await parseBody(request);
      const notes = body.notes as string;

      if (!notes?.trim()) {
        return problem(400, "VALIDATION_ERROR", "Las notas son obligatorias", instance, requestId);
      }

      const updated: Incident = {
        ...incident,
        status: "SETTLED",
        sanctionEndsAt: new Date().toISOString(),
      };

      saveIncidentRecord(updated);

      return jsonNoStore(updated, 200, requestId);
    }

    if (route.path === "/incidents/{incidentId}/annul" && route.method === "POST") {
      if (!isGlobalAdmin(actor)) {
        return problem(403, "PERMISSION_DENIED", "Solo administración global puede anular amonestaciones", instance, requestId);
      }

      const incidentId = route.params.incidentId ?? "";
      const incident = getIncidentRecord(incidentId);
      if (!incident) return problem(404, "NOT_FOUND", "Incidente no encontrado", instance, requestId);

      if (incident.status !== "ACTIVE") {
        return problem(409, "INVALID_INCIDENT_STATE", "El incidente no tiene una amonestación activa", instance, requestId);
      }

      const body = await parseBody(request);
      const notes = body.notes as string;

      if (!notes?.trim()) {
        return problem(400, "VALIDATION_ERROR", "Las notas son obligatorias", instance, requestId);
      }

      const updated: Incident = {
        ...incident,
        status: "ANNULLED",
        sanctionEndsAt: new Date().toISOString(),
      };

      saveIncidentRecord(updated);

      return jsonNoStore(updated, 200, requestId);
    }

    if (route.path === "/users/me/incidents" && route.method === "GET") {
      const allIncidents = listIncidentRecords();
      const userIncidents = allIncidents.filter(
        (incident) => incident.responsibleUserId === actor.user.id,
      );

      const status = url.searchParams.get("status") as Incident["status"] | null;
      let filtered = userIncidents;
      if (status) filtered = filtered.filter((incident) => incident.status === status);

      const active = url.searchParams.get("active");
      if (active === "true") {
        const now = new Date();
        filtered = filtered.filter(
          (incident) =>
            incident.status === "ACTIVE" &&
            (incident.sanctionEndsAt === null || new Date(incident.sanctionEndsAt) > now),
        );
      }

      filtered.sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

      return jsonNoStore(paginate(filtered, url), 200, requestId);
    }

    return problem(404, "NOT_FOUND", "Endpoint no habilitado", instance, requestId);
  } catch (error) {
    return handleMockError(error, instance, requestId);
  }
}

export { listIncidentRecords, resetIncidentMockState, getActiveSanctionsForUser, getActiveSanctions, hasActiveNoautSanction };