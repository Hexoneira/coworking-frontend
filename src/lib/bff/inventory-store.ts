import type { components } from "@/lib/api/schema";

export type Category = components["schemas"]["Category"];
export type InventoryObject = components["schemas"]["Object"];
export type ObjectHistoryEntry = components["schemas"]["ObjectHistoryEntry"];
export type Loan = components["schemas"]["Loan"];
export type Space = components["schemas"]["Space"];

type CategoryRecord = Category & {
  objectsCount: number;
};

type ObjectRecord = InventoryObject & {
  history: ObjectHistoryEntry[];
};

function toInventoryObject(record: ObjectRecord): InventoryObject {
  const value: Partial<ObjectRecord> = { ...record };
  delete value.history;
  return value as InventoryObject;
}

type LoanRecord = Loan;

const categories = new Map<string, CategoryRecord>();
const objects = new Map<string, ObjectRecord>();
const loans = new Map<string, LoanRecord>();
let categorySequence = 1;
let objectSequence = 1;
let loanSequence = 1;

function nowIso(): string {
  return new Date().toISOString();
}

function generateCategoryId(): string {
  return `C${String(categorySequence).padStart(2, "0")}`;
}

function generateObjectId(): string {
  return `E${String(objectSequence).padStart(3, "0")}`;
}

function generateLoanId(): string {
  return `P${String(loanSequence).padStart(3, "0")}`;
}

function seedInitialCategories(): void {
  categories.clear();
  const initialCategories: Omit<CategoryRecord, "objectsCount">[] = [
    { id: "C01", name: "Computadores", description: "Portátiles y equipos de cómputo" },
    { id: "C02", name: "Audio y Video", description: "Proyectores, micrófonos y cámaras" },
    { id: "C03", name: "Electrónica", description: "Kits de desarrollo, sensores y microcontroladores" },
    { id: "C04", name: "Accesorios", description: "Cables, adaptadores y periféricos" },
    { id: "C05", name: "Mobiliario", description: "Sillas, mesas y equipamiento de espacio" },
  ];
  for (const cat of initialCategories) {
    categories.set(cat.id, { ...cat, objectsCount: 0 });
    categorySequence = Math.max(categorySequence, parseInt(cat.id.slice(1), 10) + 1);
  }
}

function seedInitialObjects(): void {
  objects.clear();
  const initialObjects: Omit<ObjectRecord, "history">[] = [
    {
      id: "E001",
      ownerGroupId: "G-GLUD",
      categoryId: "C01",
      name: "Laptop Lenovo ThinkPad X1 Carbon",
      serialNumber: "LN-2025-001",
      allowsExternalLoan: true,
      estimatedValue: "4500000.00",
      currency: "COP",
      status: "AVAILABLE",
    },
    {
      id: "E002",
      ownerGroupId: "G-GLUD",
      categoryId: "C02",
      name: "Proyector Epson EB-X41",
      serialNumber: "EP-2024-014",
      allowsExternalLoan: true,
      estimatedValue: "2800000.00",
      currency: "COP",
      status: "AVAILABLE",
    },
    {
      id: "E003",
      ownerGroupId: "G-GLUD",
      categoryId: "C03",
      name: "Kit de sensores Arduino",
      serialNumber: "AR-2025-003",
      allowsExternalLoan: false,
      estimatedValue: "350000.00",
      currency: "COP",
      status: "AVAILABLE",
    },
    {
      id: "E004",
      ownerGroupId: "G-GLUD",
      categoryId: "C04",
      name: "Adaptador USB-C multipuerto",
      serialNumber: "AD-2025-014",
      allowsExternalLoan: true,
      estimatedValue: "180000.00",
      currency: "COP",
      status: "ON_LOAN",
    },
    {
      id: "E005",
      ownerGroupId: "G-GLUD",
      categoryId: "C02",
      name: "Micrófono USB Blue Yeti",
      serialNumber: "BL-2024-005",
      allowsExternalLoan: false,
      estimatedValue: "550000.00",
      currency: "COP",
      status: "MAINTENANCE",
    },
    {
      id: "E006",
      ownerGroupId: "G-AZUL",
      categoryId: "C01",
      name: "MacBook Pro 14 M3",
      serialNumber: "MB-2025-006",
      allowsExternalLoan: true,
      estimatedValue: "8900000.00",
      currency: "COP",
      status: "AVAILABLE",
    },
    {
      id: "E007",
      ownerGroupId: "G-AZUL",
      categoryId: "C03",
      name: "Raspberry Pi 5 Kit completo",
      serialNumber: "RP-2025-007",
      allowsExternalLoan: true,
      estimatedValue: "420000.00",
      currency: "COP",
      status: "AVAILABLE",
    },
    {
      id: "E008",
      ownerGroupId: "G-AZUL",
      categoryId: "C03",
      name: "Equipo de prueba interno",
      serialNumber: "TEST-2026-008",
      allowsExternalLoan: false,
      estimatedValue: "100000.00",
      currency: "COP",
      status: "AVAILABLE",
    },
  ];
  for (const obj of initialObjects) {
    const history: ObjectHistoryEntry[] = [
      { status: obj.status, changedAt: new Date(Date.now() - 86400000).toISOString(), observations: "Registro inicial del objeto" },
    ];
    if (obj.status === "ON_LOAN") {
      history.push({ status: "ON_LOAN", changedAt: new Date(Date.now() - 3 * 86400000).toISOString(), observations: "Préstamo P001 iniciado" });
    }
    if (obj.status === "MAINTENANCE") {
      history.push({ status: "MAINTENANCE", changedAt: new Date(Date.now() - 2 * 86400000).toISOString(), observations: "Enviado a mantenimiento" });
    }
    objects.set(obj.id, { ...obj, history });
    objectSequence = Math.max(objectSequence, parseInt(obj.id.slice(1), 10) + 1);
  }
  updateCategoryCounts();
}

function seedInitialLoans(): void {
  loans.clear();
  const startedAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const dueAt = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString();
  const initialLoans: LoanRecord[] = [
    {
      id: "P001",
      objectId: "E004",
      objectName: "Adaptador USB-C multipuerto",
      ownerGroupId: "G-GLUD",
      borrowerId: "U003",
      borrowerGroupId: "G-AZUL",
      loanKind: "EXTERNAL",
      startedAt,
      dueAt,
      returnedAt: null,
      status: "ACTIVE",
    },
    {
      id: "P002",
      objectId: "E006",
      objectName: "MacBook Pro 14 M3",
      ownerGroupId: "G-AZUL",
      borrowerId: "U001",
      borrowerGroupId: "G-GLUD",
      loanKind: "EXTERNAL",
      startedAt,
      dueAt,
      returnedAt: null,
      status: "ACTIVE",
    },
  ];
  for (const loan of initialLoans) {
    loans.set(loan.id, loan);
    loanSequence = Math.max(loanSequence, parseInt(loan.id.slice(1), 10) + 1);
    const obj = objects.get(loan.objectId);
    if (obj) {
      obj.status = "ON_LOAN";
    }
  }
}

function updateCategoryCounts(): void {
  for (const cat of categories.values()) {
    cat.objectsCount = [...objects.values()].filter((obj) => obj.categoryId === cat.id).length;
  }
}

function addHistoryEntry(objectId: string, status: InventoryObject["status"], observations: string): void {
  const object = objects.get(objectId);
  if (!object) return;
  object.history.push({
    status,
    changedAt: nowIso(),
    observations,
  });
}

export function resetInventoryMockState(): void {
  categorySequence = 1;
  objectSequence = 1;
  loanSequence = 1;
  seedInitialCategories();
  seedInitialObjects();
  seedInitialLoans();
}

seedInitialCategories();
seedInitialObjects();
seedInitialLoans();

export function listCategoryRecords(): Category[] {
  return [...categories.values()].map((cat) => ({
    id: cat.id,
    name: cat.name,
    description: cat.description,
  }));
}

export function getCategoryRecord(categoryId: string): Category | null {
  const cat = categories.get(categoryId);
  return cat ? { id: cat.id, name: cat.name, description: cat.description } : null;
}

export function saveCategoryRecord(category: Category): Category {
  const existing = categories.get(category.id);
  if (existing) {
    categories.set(category.id, { ...existing, name: category.name, description: category.description });
  } else {
    categories.set(category.id, { ...category, objectsCount: 0 });
  }
  return { id: category.id, name: category.name, description: category.description };
}

export function createCategoryRecord(name: string, description: string): Category {
  const id = generateCategoryId();
  const category: CategoryRecord = { id, name, description, objectsCount: 0 };
  categories.set(id, category);
  categorySequence += 1;
  return { id, name, description };
}

export function listObjectRecords(filters?: {
  ownerGroupId?: string;
  categoryId?: string;
  status?: InventoryObject["status"];
  allowsExternalLoan?: boolean;
  query?: string;
}): InventoryObject[] {
  let items = [...objects.values()].map(toInventoryObject);

  if (filters?.ownerGroupId) {
    items = items.filter((obj) => obj.ownerGroupId === filters.ownerGroupId);
  }
  if (filters?.categoryId) {
    items = items.filter((obj) => obj.categoryId === filters.categoryId);
  }
  if (filters?.status) {
    items = items.filter((obj) => obj.status === filters.status);
  }
  if (filters?.allowsExternalLoan !== undefined) {
    items = items.filter((obj) => obj.allowsExternalLoan === filters.allowsExternalLoan);
  }
  if (filters?.query) {
    const q = filters.query.trim().toLocaleLowerCase("es");
    items = items.filter(
      (obj) =>
        obj.name.toLocaleLowerCase("es").includes(q) ||
        obj.serialNumber.toLocaleLowerCase("es").includes(q) ||
        obj.id.toLocaleLowerCase("es").includes(q),
    );
  }

  return items;
}

export function getObjectRecord(objectId: string): InventoryObject | null {
  const obj = objects.get(objectId);
  if (!obj) return null;
  return toInventoryObject(obj);
}

export function getObjectRecordWithHistory(objectId: string): ObjectRecord | null {
  return objects.get(objectId) ?? null;
}

export function saveObjectRecord(object: InventoryObject): InventoryObject {
  const existing = objects.get(object.id);
  if (!existing) return null as never;
  const updated: ObjectRecord = {
    ...existing,
    ...object,
    history: existing.history,
  };
  objects.set(object.id, updated);
  updateCategoryCounts();
  return toInventoryObject(updated);
}

export function createObjectRecord(
  ownerGroupId: string,
  payload: Omit<InventoryObject, "id" | "ownerGroupId" | "status">,
): InventoryObject {
  const id = generateObjectId();
  const object: ObjectRecord = {
    id,
    ownerGroupId,
    categoryId: payload.categoryId,
    name: payload.name,
    serialNumber: payload.serialNumber,
    allowsExternalLoan: payload.allowsExternalLoan,
    estimatedValue: payload.estimatedValue,
    currency: payload.currency,
    status: "AVAILABLE",
    history: [],
  };
  objects.set(id, object);
  objectSequence += 1;
  addHistoryEntry(id, "AVAILABLE", "Registro inicial del objeto");
  updateCategoryCounts();
  return toInventoryObject(object);
}

export function changeObjectStatus(
  objectId: string,
  targetStatus: "AVAILABLE" | "MAINTENANCE" | "RETIRED",
  observations: string,
): InventoryObject | null {
  const object = objects.get(objectId);
  if (!object) return null;

  if (object.status === "ON_LOAN" && targetStatus !== "AVAILABLE") {
    return null;
  }

  object.status = targetStatus;
  addHistoryEntry(objectId, targetStatus, observations);
  updateCategoryCounts();

  return toInventoryObject(object);
}

export function getObjectHistory(objectId: string): ObjectHistoryEntry[] | null {
  const object = objects.get(objectId);
  return object ? [...object.history] : null;
}

export function listLoanRecords(filters?: {
  borrowerId?: string;
  ownerGroupId?: string;
  status?: Loan["status"];
  openOnly?: boolean;
}): Loan[] {
  let items = [...loans.values()].map((loan) => ({ ...loan }));

  if (filters?.borrowerId) {
    items = items.filter((loan) => loan.borrowerId === filters.borrowerId);
  }
  if (filters?.ownerGroupId) {
    items = items.filter((loan) => loan.ownerGroupId === filters.ownerGroupId);
  }
  if (filters?.status) {
    items = items.filter((loan) => loan.status === filters.status);
  }
  if (filters?.openOnly) {
    items = items.filter((loan) => loan.status === "ACTIVE" && loan.returnedAt === null);
  }

  return items;
}

export function getLoanRecord(loanId: string): Loan | null {
  const loan = loans.get(loanId);
  return loan ? { ...loan } : null;
}

export function createLoanRecord(
  borrowerId: string,
  borrowerGroupId: string,
  objectId: string,
  dueAt: string,
): Loan | { error: string; code: string } {
  const object = objects.get(objectId);
  if (!object) return { error: "Objeto no encontrado", code: "NOT_FOUND" };
  if (object.status !== "AVAILABLE") return { error: "El objeto no está disponible", code: "OBJECT_NOT_AVAILABLE" };
  if (!object.allowsExternalLoan && borrowerGroupId !== object.ownerGroupId) {
    return { error: "El objeto no admite préstamo externo", code: "EXTERNAL_LOAN_NOT_ALLOWED" };
  }

  const activeLoans = [...loans.values()].filter(
    (loan) => loan.borrowerId === borrowerId && loan.status === "ACTIVE" && loan.returnedAt === null,
  );
  if (activeLoans.length >= 3) {
    return { error: "El usuario ya tiene tres préstamos sin devolver", code: "LOAN_LIMIT_EXCEEDED" };
  }

  const startedAt = nowIso();
  const loanKind: Loan["loanKind"] = borrowerGroupId === object.ownerGroupId ? "INTERNAL" : "EXTERNAL";

  const loan: LoanRecord = {
    id: generateLoanId(),
    objectId,
    objectName: object.name,
    ownerGroupId: object.ownerGroupId,
    borrowerId,
    borrowerGroupId,
    loanKind,
    startedAt,
    dueAt,
    returnedAt: null,
    status: "ACTIVE",
  };
  loans.set(loan.id, loan);
  loanSequence += 1;

  object.status = "ON_LOAN";
  addHistoryEntry(objectId, "ON_LOAN", `Préstamo ${loan.id} iniciado`);

  return { ...loan };
}

export function returnLoanRecord(
  loanId: string,
  outcome: "RETURNED" | "DAMAGED" | "LOST",
  observations: string,
): { loan: Loan; incidentCreated: boolean; object: InventoryObject } | { error: string; code: string } {
  const loan = loans.get(loanId);
  if (!loan) return { error: "Préstamo no encontrado", code: "NOT_FOUND" };
  if (loan.status !== "ACTIVE" || loan.returnedAt !== null) {
    return { error: "El préstamo ya está cerrado o cancelado", code: "INVALID_LOAN_STATE" };
  }

  const object = objects.get(loan.objectId);
  if (!object) return { error: "Objeto asociado no encontrado", code: "NOT_FOUND" };

  const returnedAt = nowIso();
  let incidentCreated = false;

  switch (outcome) {
    case "RETURNED":
      loan.status = "RETURNED";
      object.status = "AVAILABLE";
      addHistoryEntry(loan.objectId, "AVAILABLE", `Devolución normal: ${observations}`);
      break;
    case "DAMAGED":
      loan.status = "DAMAGED";
      object.status = "MAINTENANCE";
      addHistoryEntry(loan.objectId, "MAINTENANCE", `Devolución con daño: ${observations}`);
      incidentCreated = true;
      break;
    case "LOST":
      loan.status = "LOST";
      object.status = "RETIRED";
      addHistoryEntry(loan.objectId, "RETIRED", `Devolución reportada como pérdida: ${observations}`);
      incidentCreated = true;
      break;
  }

  loan.returnedAt = returnedAt;
  updateCategoryCounts();

  return {
    loan: { ...loan },
    incidentCreated,
    object: toInventoryObject(object),
  };
}

export function cancelLoanRecord(loanId: string): Loan | { error: string; code: string } {
  const loan = loans.get(loanId);
  if (!loan) return { error: "Préstamo no encontrado", code: "NOT_FOUND" };
  if (loan.status !== "ACTIVE" || loan.returnedAt !== null) {
    return { error: "Solo se puede anular un préstamo activo sin entrega física", code: "INVALID_LOAN_STATE" };
  }

  loan.status = "CANCELLED";
  loan.returnedAt = nowIso();

  const object = objects.get(loan.objectId);
  if (object) {
    object.status = "AVAILABLE";
    addHistoryEntry(loan.objectId, "AVAILABLE", `Préstamo ${loanId} anulado antes de entrega`);
    updateCategoryCounts();
  }

  return { ...loan };
}