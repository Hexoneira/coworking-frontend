import {
  createCategoryRecord,
  createLoanRecord,
  createObjectRecord,
  getCategoryRecord,
  getLoanRecord,
  getObjectHistory,
  getObjectRecord,
  getObjectRecordWithHistory,
  listCategoryRecords,
  listLoanRecords,
  listObjectRecords,
  saveCategoryRecord,
  saveObjectRecord,
  changeObjectStatus,
  returnLoanRecord,
  cancelLoanRecord,
} from "./inventory-store";
import { getSpaceRecord, listSpaceRecords, saveSpaceRecord } from "./spatial-store";
import { createIncidentRecord } from "./incident-store";
import { readMockIdempotency, writeMockIdempotency } from "./mock-idempotency";
import {
  canManageGroup,
  handleMockError,
  isGlobalAdmin,
  isGroupMember,
  isStaff,
  jsonNoStore,
  paginate,
  parseBody,
  problem,
  requireMockActor,
  type MockRoute,
} from "./mock-utils";
import type { components } from "@/lib/api/schema";

type InventoryRoute = MockRoute;

function getIdempotencyKey(request: Request): string | null {
  return request.headers.get("idempotency-key");
}

const SPACE_TYPE_BY_ID: Record<string, components["schemas"]["SpaceType"]> = {
  TE01: "MEETING_ROOM",
  TE02: "COWORKING",
};

function nextSpaceId(): string {
  let sequence = listSpaceRecords().length + 1;
  let id = `ESP${String(sequence).padStart(2, "0")}`;
  while (getSpaceRecord(id)) {
    sequence += 1;
    id = `ESP${String(sequence).padStart(2, "0")}`;
  }
  return id;
}

export async function handleInventoryMock(params: {
  request: Request;
  route: InventoryRoute;
  requestId: string;
}): Promise<Response> {
  const { request, route, requestId } = params;
  const instance = `/api/v1${route.path}`;
  const actorResult = requireMockActor(request, route, requestId);
  if (actorResult instanceof Response) return actorResult;
  const actor = actorResult;

  const url = new URL(request.url);
  const idempotencyKey = getIdempotencyKey(request);

  try {
    if (route.path === "/categories" && route.method === "GET") {
      const items = listCategoryRecords();
      return jsonNoStore(paginate(items, url), 200, requestId);
    }

    if (route.path === "/categories" && route.method === "POST") {
      if (!isGlobalAdmin(actor)) return problem(403, "PERMISSION_DENIED", "Solo administración global puede crear categorías", instance, requestId);
      const body = await parseBody(request);
      const name = (body.name as string)?.trim();
      const description = (body.description as string)?.trim();
      if (!name || !description) return problem(422, "VALIDATION_ERROR", "Nombre y descripción son obligatorios", instance, requestId);

      const existing = readMockIdempotency({ actorId: actor.user.id, operation: "createCategory", key: idempotencyKey, body });
      if (existing) {
        return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      }

      const category = createCategoryRecord(name, description);
      writeMockIdempotency({ actorId: actor.user.id, operation: "createCategory", key: idempotencyKey!, requestBody: body, body: category, status: 201 });
      return jsonNoStore(category, 201, requestId);
    }

    if (route.path === "/categories/{categoryId}" && route.method === "PATCH") {
      if (!isGlobalAdmin(actor)) return problem(403, "PERMISSION_DENIED", "Solo administración global puede editar categorías", instance, requestId);
      const categoryId = route.params.categoryId ?? "";
      const existingCat = getCategoryRecord(categoryId);
      if (!existingCat) return problem(404, "NOT_FOUND", "Categoría no encontrada", instance, requestId);

      const body = await parseBody(request);
      const name = (body.name as string)?.trim();
      const description = (body.description as string)?.trim();
      const updated = saveCategoryRecord({
        id: categoryId,
        name: name ?? existingCat.name,
        description: description ?? existingCat.description,
      });
      return jsonNoStore(updated, 200, requestId);
    }

    if (route.path === "/spaces" && route.method === "GET") {
      const type = url.searchParams.get("type");
      const usageMode = url.searchParams.get("usageMode");
      const operationalStatus = url.searchParams.get("operationalStatus");
      const minCapacity = Number.parseInt(url.searchParams.get("minCapacity") ?? "1", 10) || 1;
      const items = listSpaceRecords().filter(
        (space) =>
          (!type || space.type === type) &&
          (!usageMode || space.usageMode === usageMode) &&
          (!operationalStatus || space.operationalStatus === operationalStatus) &&
          space.capacity >= minCapacity,
      );
      return jsonNoStore(paginate(items, url), 200, requestId);
    }

    if (route.path === "/spaces" && route.method === "POST") {
      if (!isGlobalAdmin(actor)) return problem(403, "PERMISSION_DENIED", "Solo administración global puede crear espacios", instance, requestId);
      const body = await parseBody(request);
      const existing = readMockIdempotency({ actorId: actor.user.id, operation: "createSpace", key: idempotencyKey, body });
      if (existing) return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      const payload = body as unknown as components["schemas"]["CreateSpaceRequest"];
      const type = SPACE_TYPE_BY_ID[payload.typeId];
      if (!payload.name?.trim() || !type || !payload.locationId || !["RESERVABLE", "FREE_ACCESS"].includes(payload.usageMode) || !Number.isInteger(payload.capacity) || payload.capacity < 1) {
        return problem(422, "VALIDATION_ERROR", "Nombre, tipo, capacidad, modalidad y ubicación deben ser válidos", instance, requestId);
      }
      const space = saveSpaceRecord({
        id: nextSpaceId(),
        name: payload.name.trim(),
        type,
        capacity: payload.capacity,
        usageMode: payload.usageMode,
        operationalStatus: "OPERATIONAL",
        locationId: payload.locationId,
      });
      writeMockIdempotency({ actorId: actor.user.id, operation: "createSpace", key: idempotencyKey!, requestBody: body, body: space, status: 201 });
      return jsonNoStore(space, 201, requestId);
    }

    if (route.path === "/spaces/{spaceId}" && route.method === "GET") {
      const space = getSpaceRecord(route.params.spaceId ?? "");
      if (!space) return problem(404, "NOT_FOUND", "Espacio no encontrado", instance, requestId);
      return jsonNoStore(space, 200, requestId);
    }

    if (route.path === "/spaces/{spaceId}" && route.method === "PATCH") {
      if (!isGlobalAdmin(actor)) return problem(403, "PERMISSION_DENIED", "Solo administración global puede editar espacios", instance, requestId);
      const current = getSpaceRecord(route.params.spaceId ?? "");
      if (!current) return problem(404, "NOT_FOUND", "Espacio no encontrado", instance, requestId);
      const body = await parseBody(request);
      const payload = body as unknown as components["schemas"]["UpdateSpaceRequest"];
      const type = payload.typeId === undefined ? current.type : SPACE_TYPE_BY_ID[payload.typeId];
      const capacity = payload.capacity ?? current.capacity;
      if (!type || !Number.isInteger(capacity) || capacity < 1) {
        return problem(422, "VALIDATION_ERROR", "El tipo o la capacidad no son válidos", instance, requestId);
      }
      const space = saveSpaceRecord({
        ...current,
        name: payload.name?.trim() || current.name,
        type,
        capacity,
        usageMode: payload.usageMode ?? current.usageMode,
        operationalStatus: payload.operationalStatus ?? current.operationalStatus,
        locationId: payload.locationId ?? current.locationId,
      });
      return jsonNoStore(space, 200, requestId);
    }

    if (route.path === "/objects" && route.method === "GET") {
      const filters = {
        ownerGroupId: url.searchParams.get("ownerGroupId") ?? undefined,
        categoryId: url.searchParams.get("categoryId") ?? undefined,
        status: url.searchParams.get("status") as components["schemas"]["Object"]["status"] | undefined,
        allowsExternalLoan: url.searchParams.has("allowsExternalLoan") ? url.searchParams.get("allowsExternalLoan") === "true" : undefined,
        query: url.searchParams.get("query") ?? undefined,
      };
      const items = listObjectRecords(filters);
      return jsonNoStore(paginate(items, url), 200, requestId);
    }

    if (route.path === "/groups/{groupId}/objects" && route.method === "POST") {
      const groupId = route.params.groupId ?? "";
      if (!canManageGroup(actor, groupId)) {
        return problem(403, "PERMISSION_DENIED", "No eres administrador del grupo ni global", instance, requestId);
      }

      const body = await parseBody(request);

      const existing = readMockIdempotency({ actorId: actor.user.id, operation: `createObject:${groupId}`, key: idempotencyKey, body });
      if (existing) {
        return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      }

      const categoryId = body.categoryId as string;
      const name = (body.name as string)?.trim();
      const serialNumber = (body.serialNumber as string)?.trim();
      const allowsExternalLoan = body.allowsExternalLoan as boolean;
      const estimatedValue = body.estimatedValue as string;
      const currency = (body.currency as string) ?? "COP";

      if (!categoryId || !name || !serialNumber || allowsExternalLoan === undefined || !estimatedValue) {
        return problem(422, "VALIDATION_ERROR", "Todos los campos son obligatorios", instance, requestId);
      }

      if (!/^\d+\.\d{2}$/.test(estimatedValue)) {
        return problem(422, "VALIDATION_ERROR", "El valor estimado debe tener formato decimal con dos decimales", instance, requestId);
      }

      const cat = getCategoryRecord(categoryId);
      if (!cat) return problem(404, "NOT_FOUND", "Categoría no encontrada", instance, requestId);

      const existingSerial = [...listObjectRecords()].find((obj) => obj.serialNumber === serialNumber);
      if (existingSerial) return problem(409, "VALIDATION_ERROR", "El número de serie ya existe", instance, requestId);

      const object = createObjectRecord(groupId, { categoryId, name, serialNumber, allowsExternalLoan, estimatedValue, currency });
      writeMockIdempotency({ actorId: actor.user.id, operation: `createObject:${groupId}`, key: idempotencyKey!, requestBody: body, body: object, status: 201 });
      return jsonNoStore(object, 201, requestId);
    }

    if (route.path === "/objects/{objectId}" && route.method === "GET") {
      const objectId = route.params.objectId ?? "";
      const object = getObjectRecord(objectId);
      if (!object) return problem(404, "NOT_FOUND", "Objeto no encontrado", instance, requestId);
      return jsonNoStore(object, 200, requestId);
    }

    if (route.path === "/objects/{objectId}" && route.method === "PATCH") {
      const objectId = route.params.objectId ?? "";
      const object = getObjectRecordWithHistory(objectId);
      if (!object) return problem(404, "NOT_FOUND", "Objeto no encontrado", instance, requestId);
      if (!canManageGroup(actor, object.ownerGroupId)) {
        return problem(403, "PERMISSION_DENIED", "No eres administrador del grupo propietario ni global", instance, requestId);
      }

      const body = await parseBody(request);
      const updates: Partial<components["schemas"]["UpdateObjectRequest"]> = {};
      if (body.categoryId !== undefined) updates.categoryId = body.categoryId as string;
      if (body.name !== undefined) updates.name = (body.name as string).trim();
      if (body.serialNumber !== undefined) updates.serialNumber = (body.serialNumber as string).trim();
      if (body.allowsExternalLoan !== undefined) updates.allowsExternalLoan = body.allowsExternalLoan as boolean;
      if (body.estimatedValue !== undefined) updates.estimatedValue = body.estimatedValue as string;

      if (updates.estimatedValue && !/^\d+\.\d{2}$/.test(updates.estimatedValue)) {
        return problem(422, "VALIDATION_ERROR", "El valor estimado debe tener formato decimal con dos decimales", instance, requestId);
      }

      if (updates.serialNumber && updates.serialNumber !== object.serialNumber) {
        const existingSerial = [...listObjectRecords()].find((obj) => obj.serialNumber === updates.serialNumber && obj.id !== objectId);
        if (existingSerial) return problem(409, "VALIDATION_ERROR", "El número de serie ya existe", instance, requestId);
      }

      const updated = saveObjectRecord({ ...object, ...updates });
      return jsonNoStore(updated, 200, requestId);
    }

    if (route.path === "/objects/{objectId}/status" && route.method === "POST") {
      const objectId = route.params.objectId ?? "";
      const object = getObjectRecordWithHistory(objectId);
      if (!object) return problem(404, "NOT_FOUND", "Objeto no encontrado", instance, requestId);
      if (!canManageGroup(actor, object.ownerGroupId)) {
        return problem(403, "PERMISSION_DENIED", "No eres administrador del grupo propietario ni global", instance, requestId);
      }

      const body = await parseBody(request);
      const targetStatus = body.targetStatus as "AVAILABLE" | "MAINTENANCE" | "RETIRED";
      const observations = (body.observations as string)?.trim();

      if (!targetStatus || !["AVAILABLE", "MAINTENANCE", "RETIRED"].includes(targetStatus)) {
        return problem(422, "VALIDATION_ERROR", "Estado objetivo inválido", instance, requestId);
      }
      if (!observations) return problem(422, "VALIDATION_ERROR", "Las observaciones son obligatorias", instance, requestId);

      if (object.status === "ON_LOAN" && targetStatus !== "AVAILABLE") {
        return problem(409, "INVALID_LOAN_STATE", "No se puede cambiar el estado de un objeto en préstamo", instance, requestId);
      }

      const updated = changeObjectStatus(objectId, targetStatus, observations);
      if (!updated) return problem(409, "INVALID_LOAN_STATE", "No se puede cambiar el estado de un objeto en préstamo", instance, requestId);
      return jsonNoStore(updated, 200, requestId);
    }

    if (route.path === "/objects/{objectId}/history" && route.method === "GET") {
      const objectId = route.params.objectId ?? "";
      const object = getObjectRecordWithHistory(objectId);
      if (!object) return problem(404, "NOT_FOUND", "Objeto no encontrado", instance, requestId);
      if (!isStaff(actor) && !isGroupMember(actor, object.ownerGroupId)) {
        return problem(403, "PERMISSION_DENIED", "No tienes alcance para ver el historial de este objeto", instance, requestId);
      }
      const history = getObjectHistory(objectId);
      return jsonNoStore(history ?? [], 200, requestId);
    }

    if (route.path === "/loans" && route.method === "GET") {
      const borrowerId = url.searchParams.get("borrowerId") ?? undefined;
      const ownerGroupId = url.searchParams.get("ownerGroupId") ?? undefined;
      const status = url.searchParams.get("status") as components["schemas"]["Loan"]["status"] | undefined;
      const openOnly = url.searchParams.get("open") === "true";

      let items: components["schemas"]["Loan"][];

      if (borrowerId === "me" || (!borrowerId && !ownerGroupId && !isStaff(actor))) {
        items = listLoanRecords({ borrowerId: actor.user.id, status, openOnly });
      } else if (ownerGroupId) {
        if (!canManageGroup(actor, ownerGroupId) && !isStaff(actor)) {
          return problem(403, "PERMISSION_DENIED", "No eres administrador del grupo propietario ni staff", instance, requestId);
        }
        items = listLoanRecords({ ownerGroupId, status, openOnly });
      } else if (borrowerId) {
        if (!isStaff(actor) && actor.user.id !== borrowerId) {
          return problem(403, "PERMISSION_DENIED", "Solo puedes consultar tus propios préstamos", instance, requestId);
        }
        items = listLoanRecords({ borrowerId, status, openOnly });
      } else {
        if (!isStaff(actor)) return problem(403, "PERMISSION_DENIED", "No tienes permiso para consultar todos los préstamos", instance, requestId);
        items = listLoanRecords({ status, openOnly });
      }

      return jsonNoStore(paginate(items, url), 200, requestId);
    }

    if (route.path === "/loans" && route.method === "POST") {
      const body = await parseBody(request);
      const objectId = body.objectId as string;
      const dueAt = body.dueAt as string;

      if (!objectId || !dueAt) return problem(422, "VALIDATION_ERROR", "objectId y dueAt son obligatorios", instance, requestId);

      const object = getObjectRecord(objectId);
      if (!object) return problem(404, "NOT_FOUND", "Objeto no encontrado", instance, requestId);

      const borrowerGroupId = actor.memberships.find((m) => m.status === "ACTIVE")?.groupId ?? "";
      if (!borrowerGroupId) return problem(403, "MEMBERSHIP_REQUIRED", "Se requiere membresía activa", instance, requestId);

      const dueDate = new Date(dueAt);
      const now = new Date();
      if (dueDate <= now) return problem(422, "VALIDATION_ERROR", "dueAt debe ser futuro", instance, requestId);
      if (dueDate.getTime() - now.getTime() > 7 * 24 * 60 * 60 * 1000) {
        return problem(422, "VALIDATION_ERROR", "dueAt no puede ser mayor a 7 días desde ahora", instance, requestId);
      }

      const existing = readMockIdempotency({ actorId: actor.user.id, operation: "createLoan", key: idempotencyKey, body });
      if (existing) {
        return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      }

      const result = createLoanRecord(actor.user.id, borrowerGroupId, objectId, dueAt);
      if ("error" in result) {
        return problem(result.code === "LOAN_LIMIT_EXCEEDED" ? 409 : 409, result.code, result.error, instance, requestId);
      }

      writeMockIdempotency({ actorId: actor.user.id, operation: "createLoan", key: idempotencyKey!, requestBody: body, body: result, status: 201 });
      return jsonNoStore(result, 201, requestId);
    }

    if (route.path === "/loans/{loanId}" && route.method === "GET") {
      const loanId = route.params.loanId ?? "";
      const loan = getLoanRecord(loanId);
      if (!loan) return problem(404, "NOT_FOUND", "Préstamo no encontrado", instance, requestId);

      const object = getObjectRecord(loan.objectId);
      const isBorrower = loan.borrowerId === actor.user.id;
      const isOwnerAdmin = object && canManageGroup(actor, object.ownerGroupId);

      if (!isBorrower && !isOwnerAdmin && !isStaff(actor)) {
        return problem(403, "PERMISSION_DENIED", "No tienes permiso para ver este préstamo", instance, requestId);
      }

      return jsonNoStore(loan, 200, requestId);
    }

    if (route.path === "/loans/{loanId}/return" && route.method === "POST") {
      const loanId = route.params.loanId ?? "";
      const loan = getLoanRecord(loanId);
      if (!loan) return problem(404, "NOT_FOUND", "Préstamo no encontrado", instance, requestId);

      const object = getObjectRecord(loan.objectId);
      if (!object) return problem(404, "NOT_FOUND", "Objeto asociado no encontrado", instance, requestId);

      if (!canManageGroup(actor, object.ownerGroupId) && !isGlobalAdmin(actor)) {
        return problem(403, "PERMISSION_DENIED", "Solo el administrador del grupo propietario o admin global puede confirmar devoluciones", instance, requestId);
      }

      const body = await parseBody(request);
      const outcome = body.outcome as "RETURNED" | "DAMAGED" | "LOST";
      const observations = (body.observations as string)?.trim();

      if (!outcome || !["RETURNED", "DAMAGED", "LOST"].includes(outcome)) {
        return problem(422, "VALIDATION_ERROR", "Resultado de devolución inválido", instance, requestId);
      }
      if (!observations) return problem(422, "VALIDATION_ERROR", "Las observaciones son obligatorias", instance, requestId);

      const existing = readMockIdempotency({ actorId: actor.user.id, operation: `returnLoan:${loanId}`, key: idempotencyKey, body });
      if (existing) {
        return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      }

      if (loan.status !== "ACTIVE" || loan.returnedAt !== null) {
        return problem(409, "INVALID_LOAN_STATE", "El préstamo ya está cerrado o cancelado", instance, requestId);
      }

      const result = returnLoanRecord(loanId, outcome, observations);
      if ("error" in result) {
        return problem(result.code === "INVALID_LOAN_STATE" ? 409 : 404, result.code, result.error, instance, requestId);
      }

      if (result.incidentCreated) {
        createIncidentRecord({
          type: outcome === "DAMAGED" ? "DAMAGE" : "LOSS",
          description: observations,
          occurredAt: new Date().toISOString(),
          responsibleUserId: loan.borrowerId,
          responsibilityBasis: "DIRECT",
          relatedLoanId: loanId,
          objectId: loan.objectId,
          spaceId: null,
          relatedInvitationId: null,
        });
      }

      writeMockIdempotency({ actorId: actor.user.id, operation: `returnLoan:${loanId}`, key: idempotencyKey!, requestBody: body, body: result, status: 200 });
      return jsonNoStore(result, 200, requestId);
    }

    if (route.path === "/loans/{loanId}/cancel" && route.method === "POST") {
      if (!isGlobalAdmin(actor)) return problem(403, "PERMISSION_DENIED", "Solo administración global puede anular préstamos", instance, requestId);

      const loanId = route.params.loanId ?? "";
      const loan = getLoanRecord(loanId);
      if (!loan) return problem(404, "NOT_FOUND", "Préstamo no encontrado", instance, requestId);

      if (loan.status !== "ACTIVE" || loan.returnedAt !== null) {
        return problem(409, "INVALID_LOAN_STATE", "Solo se puede anular un préstamo activo sin entrega física", instance, requestId);
      }

      const body = await parseBody(request);
      const existing = readMockIdempotency({ actorId: actor.user.id, operation: `cancelLoan:${loanId}`, key: idempotencyKey, body });
      if (existing) {
        return jsonNoStore(existing.body, existing.status, requestId, { "Idempotent-Replay": "true" });
      }

      const result = cancelLoanRecord(loanId);
      if ("error" in result) {
        return problem(409, result.code, result.error, instance, requestId);
      }

      writeMockIdempotency({ actorId: actor.user.id, operation: `cancelLoan:${loanId}`, key: idempotencyKey!, requestBody: body, body: result, status: 200 });
      return jsonNoStore(result, 200, requestId);
    }

    if (route.path === "/users/me/loans" && route.method === "GET") {
      const status = url.searchParams.get("status") as components["schemas"]["Loan"]["status"] | undefined;
      const openOnly = url.searchParams.get("open") === "true";
      const items = listLoanRecords({ borrowerId: actor.user.id, status, openOnly });
      return jsonNoStore(paginate(items, url), 200, requestId);
    }

    return problem(404, "NOT_FOUND", "Endpoint no habilitado", instance, requestId);
  } catch (error) {
    return handleMockError(error, instance, requestId, {
      NOT_FOUND: { status: 404, title: "Recurso no encontrado" },
      OBJECT_NOT_AVAILABLE: { status: 409, title: "El objeto no está disponible" },
      EXTERNAL_LOAN_NOT_ALLOWED: { status: 409, title: "El objeto no admite préstamo externo" },
      LOAN_LIMIT_EXCEEDED: { status: 409, title: "El usuario ya tiene tres préstamos sin devolver" },
      INVALID_LOAN_STATE: { status: 409, title: "El préstamo ya está cerrado o cancelado" },
    });
  }
}

export {
  listCategoryRecords,
  listObjectRecords,
  listLoanRecords,
  resetInventoryMockState,
} from "./inventory-store";
export { getSpaceRecord, listSpaceRecords, saveSpaceRecord } from "./spatial-store";
export { createIncidentRecord } from "./incident-store";