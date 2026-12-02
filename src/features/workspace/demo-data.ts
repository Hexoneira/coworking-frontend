export type WorkspaceSection =
  | "resumen"
  | "inventario"
  | "miembros"
  | "invitados"
  | "convivencia"
  | "solicitudes";

export type DemoTone = "success" | "warning" | "danger" | "info";

export interface DemoRow {
  id: string;
  primary: string;
  secondary: string;
  details: string;
  status?: { label: string; tone: DemoTone };
  action?: string;
}

export interface DemoMetric {
  label: string;
  value: string;
  note?: string;
}

export interface WorkspacePageConfig {
  eyebrow: string;
  title: string;
  description: string;
  actionLabel: string;
  tableTitle: string;
  tableDescription: string;
  metrics: DemoMetric[];
  rows: DemoRow[];
  actionFields: string[];
  notice?: string;
}

type DemoTuple = [
  id: string,
  primary: string,
  secondary: string,
  status?: DemoRow["status"],
  action?: string,
];

function status(label: string, tone: DemoTone): NonNullable<DemoRow["status"]> {
  return { label, tone };
}

function metric(label: string, value: string, note?: string): DemoMetric {
  return { label, value, note };
}

function row([id, primary, secondary, rowStatus, action = "Ver detalle"]: DemoTuple): DemoRow {
  return {
    id,
    primary,
    secondary,
    details: `${id}: ${primary}. Registro ilustrativo, no conectado al servicio.`,
    status: rowStatus,
    action,
  };
}

export const WORKSPACE_PAGES: Record<WorkspaceSection, WorkspacePageConfig> = {
  resumen: {
    eyebrow: "TERCER PISO · ESTADO OPERATIVO",
    title: "Resumen del piso",
    description: "Una lectura compartida de espacios, recursos y comunidad.",
    actionLabel: "Nueva solicitud",
    tableTitle: "Actividad reciente",
    tableDescription: "Registros de muestra para explorar la interfaz.",
    metrics: [
      metric("Recursos registrados", "22", "18 disponibles"),
      metric("Miembros activos", "24", "2 administradores"),
      metric("Pases activos", "1", "1 por vencer hoy"),
      metric("Solicitudes pendientes", "3", "Préstamos y reservas"),
    ],
    rows: [
      row(["PR-203", "Préstamo · Cámara web", "Laura Peña · por revisar", status("Pendiente", "warning")]),
      row(["RS-119", "Reserva · Sala de juntas", "Diego Mora · 25 nov, 14:00", status("Por revisar", "info")]),
      row(["RC-2026-018", "Devolución pendiente", "Mateo Cruz · 23 nov", status("En revisión", "warning")]),
    ],
    actionFields: ["Recurso o espacio", "Fecha y hora", "Motivo"],
  },
  inventario: {
    eyebrow: "GLUD · GESTIÓN",
    title: "Inventario",
    description: "Recursos y espacios bajo responsabilidad del grupo.",
    actionLabel: "Añadir recurso",
    tableTitle: "Recursos del grupo",
    tableDescription: "Actualizado hace 8 minutos · historial conservado",
    metrics: [
      metric("Elementos registrados", "22"),
      metric("Disponibles", "18"),
      metric("En préstamo", "3"),
      metric("Mantenimiento", "1"),
    ],
    rows: [
      row(["PR-008", "Proyector Epson EB-X41", "PR-008 · Grupo GLUD", status("Disponible", "success")]),
      row(["AC-014", "Adaptador USB-C multipuerto", "AC-014 · Juan Rivera", status("En préstamo", "warning")]),
      row(["EL-003", "Kit de sensores Arduino", "EL-003 · Grupo GLUD", status("Disponible", "success")]),
      row(["SJ-001", "Sala de juntas", "SJ-001 · Administración", status("Espacio", "info")]),
      row(["AU-005", "Micrófono USB", "AU-005 · Grupo GLUD", status("Mantenimiento", "danger")]),
    ],
    actionFields: ["Nombre del recurso", "Código interno", "Descripción"],
  },
  miembros: {
    eyebrow: "GLUD · COMUNIDAD",
    title: "Miembros",
    description: "Personas activas y membresías del grupo.",
    actionLabel: "Agregar miembro",
    tableTitle: "Personas del grupo",
    tableDescription: "Los cambios de membresía conservan su historial.",
    metrics: [
      metric("Miembros activos", "24"),
      metric("Administradores", "2"),
      metric("Invitaciones pendientes", "1"),
      metric("Membresías por revisar", "0"),
    ],
    rows: [
      row(["U001", "Camilo Méndez", "Administrador · desde feb 2025", status("Activo", "success")]),
      row(["U002", "Lucía Pardo", "Administradora · desde mar 2025", status("Activa", "success")]),
      row(["U003", "Valentina Rojas", "Miembro · desde ago 2025", status("Activa", "success")]),
      row(["U004", "Juan Rivera", "Miembro · desde sep 2025", status("Activo", "success")]),
      row(["U005", "Ana Salcedo", "Miembro · desde ene 2026", status("Activa", "success")]),
    ],
    actionFields: ["Documento universitario", "Nombre completo", "Correo"],
  },
  invitados: {
    eyebrow: "GLUD · ACCESO TEMPORAL",
    title: "Invitados",
    description: "Pases con anfitrión miembro y vigencia acotada.",
    actionLabel: "Crear pase",
    tableTitle: "Pases de invitado",
    tableDescription: "El invitado recibe un carnet temporal con QR revocable.",
    metrics: [
      metric("Pases activos", "1"),
      metric("Ingresos hoy", "3"),
      metric("Límite de invitados", "1", "por miembro"),
      metric("Por vencer hoy", "1"),
    ],
    rows: [
      row(["INV-042", "Andrea Torres", "Anfitriona Ana Salcedo · hoy hasta 17:00", status("Activo", "success"), "Ver pase"]),
      row(["INV-041", "Felipe Rincón", "Anfitriona Valentina Rojas · ayer 10:00–16:00", status("Finalizado", "info")]),
      row(["INV-039", "Invitación cancelada", "Anfitrión Juan Rivera · 22 nov", status("Revocado", "danger")]),
    ],
    actionFields: ["Nombre del invitado", "Correo de contacto", "Vigencia"],
    notice:
      "El anfitrión es responsable del acceso. Un miembro solo puede tener un invitado activo a la vez.",
  },
  convivencia: {
    eyebrow: "GLUD · CONVIVENCIA",
    title: "Registros de convivencia",
    description: "Revisión humana, trazabilidad y derecho a responder.",
    actionLabel: "Registrar hecho",
    tableTitle: "Seguimiento",
    tableDescription: "Las sanciones activas bloquean reservas y préstamos.",
    metrics: [
      metric("En revisión", "2"),
      metric("Activas", "1"),
      metric("Observaciones recibidas", "1"),
      metric("Cerradas este período", "4"),
    ],
    rows: [
      row(["RC-2026-018", "Mateo Cruz", "Devolución pendiente · 23 nov", status("En revisión", "warning"), "Revisar"]),
      row(["RC-2026-017", "Andrea Torres", "Acceso fuera de horario · 22 nov", status("Observación recibida", "warning"), "Revisar"]),
      row(["RC-2026-009", "Samuel Díaz", "Equipo devuelto · 5 nov", status("Activa", "danger")]),
    ],
    actionFields: ["Persona involucrada", "Tipo de hecho", "Descripción"],
    notice:
      "Cada proceso requiere revisión de una persona. Esta vista no emite ni modifica sanciones.",
  },
  solicitudes: {
    eyebrow: "GLUD · OPERACIÓN",
    title: "Solicitudes",
    description: "Préstamos y reservas con disponibilidad compartida.",
    actionLabel: "Nueva solicitud",
    tableTitle: "Solicitudes pendientes",
    tableDescription: "La disponibilidad se valida al confirmar para evitar cruces.",
    metrics: [
      metric("Por revisar", "3"),
      metric("Préstamos activos", "7"),
      metric("Reservas próximas", "4"),
      metric("Límite por persona", "3", "préstamos"),
    ],
    rows: [
      row(["PR-203", "Préstamo · Cámara web", "Laura Peña · 24 nov, 10:30", status("Pendiente", "warning"), "Revisar"]),
      row(["RS-119", "Reserva · Sala de juntas", "Diego Mora · 25 nov, 14:00", status("Pendiente", "warning"), "Revisar"]),
      row(["PR-202", "Préstamo · Kit Arduino", "Paula Gil · 24–26 nov", status("Pendiente", "warning"), "Revisar"]),
    ],
    actionFields: ["Tipo de solicitud", "Recurso o espacio", "Fecha y hora"],
  },
};

export interface WorkspaceNavItem {
  href: string;
  label: string;
  group?: string;
}

export const WORKSPACE_NAV: WorkspaceNavItem[] = [
  { href: "/resumen", label: "Resumen", group: "ESPACIO DE TRABAJO" },
  { href: "/inventario", label: "Inventario", group: "OPERACIÓN" },
  { href: "/prestamos", label: "Préstamos" },
  { href: "/solicitudes", label: "Reservas" },
  { href: "/miembros", label: "Miembros", group: "COMUNIDAD" },
  { href: "/invitados", label: "Invitados" },
  { href: "/convivencia", label: "Convivencia" },
  { href: "/acceso", label: "Acceso", group: "CONTROL Y ANÁLISIS" },
  { href: "/reportes", label: "Reportes" },
];

export const WORKSPACE_MEMBER_NAV: WorkspaceNavItem[] = [
  { href: "/inventario", label: "Inventario", group: "OPERACIÓN" },
  { href: "/prestamos", label: "Mis préstamos" },
  { href: "/solicitudes", label: "Mis reservas" },
  { href: "/invitados", label: "Invitados", group: "COMUNIDAD" },
  { href: "/convivencia", label: "Mi convivencia" },
];

export const WORKSPACE_STAFF_NAV: WorkspaceNavItem[] = [
  { href: "/acceso", label: "Acceso", group: "CONTROL Y ANÁLISIS" },
  { href: "/inventario", label: "Inventario" },
  { href: "/convivencia", label: "Convivencia" },
  { href: "/reportes", label: "Reportes" },
];

export const WORKSPACE_ADMIN_NAV: WorkspaceNavItem[] = [
  ...WORKSPACE_NAV,
  { href: "/grupos", label: "Grupos", group: "ADMINISTRACIÓN GLOBAL" },
  { href: "/usuarios", label: "Usuarios" },
  { href: "/buscar", label: "Búsqueda SQL", group: "PROYECTO BD" },
  { href: "/alertas", label: "Alertas" },
  { href: "/vistas", label: "Vistas" },
  { href: "/roles-bd", label: "Roles BD" },
  { href: "/transacciones", label: "Transacciones" },
  { href: "/seguridad", label: "Inyección SQL" },
];

export const DEMO_QR_VALUE = "COWORKING-UD-DEMO-NO-VALIDO";
