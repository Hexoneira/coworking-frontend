const ENUM_LABELS: Record<string, string> = {
  ACTIVE: "Activo",
  APPROVED: "Confirmada",
  AVAILABLE: "Disponible",
  CANCELLED: "Cancelada",
  CONFIRMED: "Confirmada",
  COWORKING: "Zona de trabajo",
  ENDED: "Finalizada",
  FREE_ACCESS: "Acceso libre",
  GLOBAL_ADMIN: "Administración global",
  GROUP_ADMIN: "Administración de grupo",
  MAINTENANCE: "En mantenimiento",
  MEETING_ROOM: "Sala de reuniones",
  MEMBER: "Miembro",
  ON_LOAN: "Prestado",
  OPERATIONAL: "Operativo",
  PENDING: "Pendiente",
  RECEPTIONIST: "Recepción",
  REJECTED: "Rechazada",
  RESERVABLE: "Reservable",
  RETIRED: "Retirado",
  RETURNED: "Devuelto",
  SUPERVISOR: "Supervisor",
  SUSPENDED: "Suspendida",
  AUDITOR: "Auditoría",
};

export function getWorkspaceEnumLabel(value: string): string {
  return ENUM_LABELS[value] ?? value;
}
