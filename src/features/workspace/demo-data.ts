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

export const WORKSPACE_PAGES: Record<WorkspaceSection, WorkspacePageConfig> = {
  resumen: {
    eyebrow: "TERCER PISO · ESTADO OPERATIVO",
    title: "Resumen del piso",
    description: "Una lectura compartida de espacios, recursos y comunidad.",
    actionLabel: "Nueva solicitud",
    tableTitle: "Actividad reciente",
    tableDescription: "Registros de muestra para explorar la interfaz.",
    metrics: [
      { label: "Recursos registrados", value: "22", note: "18 disponibles" },
      { label: "Miembros activos", value: "24", note: "2 administradores" },
      { label: "Pases activos", value: "1", note: "1 por vencer hoy" },
      { label: "Solicitudes pendientes", value: "3", note: "Préstamos y reservas" },
    ],
    rows: [
      {
        id: "PR-203",
        primary: "Préstamo · Cámara web",
        secondary: "Laura Peña · por revisar",
        details: "Solicitud PR-203. Registro ilustrativo, no conectado al servicio.",
        status: { label: "Pendiente", tone: "warning" },
        action: "Ver detalle",
      },
      {
        id: "RS-119",
        primary: "Reserva · Sala de juntas",
        secondary: "Diego Mora · 25 nov, 14:00",
        details: "Solicitud RS-119. Registro ilustrativo, no conectado al servicio.",
        status: { label: "Por revisar", tone: "info" },
        action: "Ver detalle",
      },
      {
        id: "RC-2026-018",
        primary: "Devolución pendiente",
        secondary: "Mateo Cruz · 23 nov",
        details: "Registro RC-2026-018. Registro ilustrativo, no conectado al servicio.",
        status: { label: "En revisión", tone: "warning" },
        action: "Ver detalle",
      },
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
      { label: "Elementos registrados", value: "22" },
      { label: "Disponibles", value: "18" },
      { label: "En préstamo", value: "3" },
      { label: "Mantenimiento", value: "1" },
    ],
    rows: [
      {
        id: "PR-008",
        primary: "Proyector Epson EB-X41",
        secondary: "PR-008 · Grupo GLUD",
        details: "Recurso de muestra en estado disponible.",
        status: { label: "Disponible", tone: "success" },
        action: "Ver detalle",
      },
      {
        id: "AC-014",
        primary: "Adaptador USB-C multipuerto",
        secondary: "AC-014 · Juan Rivera",
        details: "Recurso de muestra actualmente en préstamo.",
        status: { label: "En préstamo", tone: "warning" },
        action: "Ver detalle",
      },
      {
        id: "EL-003",
        primary: "Kit de sensores Arduino",
        secondary: "EL-003 · Grupo GLUD",
        details: "Recurso de muestra en estado disponible.",
        status: { label: "Disponible", tone: "success" },
        action: "Ver detalle",
      },
      {
        id: "SJ-001",
        primary: "Sala de juntas",
        secondary: "SJ-001 · Administración",
        details: "Espacio compartido de muestra.",
        status: { label: "Espacio", tone: "info" },
        action: "Ver detalle",
      },
      {
        id: "AU-005",
        primary: "Micrófono USB",
        secondary: "AU-005 · Grupo GLUD",
        details: "Recurso de muestra en mantenimiento.",
        status: { label: "Mantenimiento", tone: "danger" },
        action: "Ver detalle",
      },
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
      { label: "Miembros activos", value: "24" },
      { label: "Administradores", value: "2" },
      { label: "Invitaciones pendientes", value: "1" },
      { label: "Membresías por revisar", value: "0" },
    ],
    rows: [
      {
        id: "U001",
        primary: "Camilo Méndez",
        secondary: "Administrador · desde feb 2025",
        details: "Membresía ilustrativa del grupo GLUD.",
        status: { label: "Activo", tone: "success" },
        action: "Ver detalle",
      },
      {
        id: "U002",
        primary: "Lucía Pardo",
        secondary: "Administradora · desde mar 2025",
        details: "Membresía ilustrativa del grupo GLUD.",
        status: { label: "Activa", tone: "success" },
        action: "Ver detalle",
      },
      {
        id: "U003",
        primary: "Valentina Rojas",
        secondary: "Miembro · desde ago 2025",
        details: "Membresía ilustrativa del grupo GLUD.",
        status: { label: "Activa", tone: "success" },
        action: "Ver detalle",
      },
      {
        id: "U004",
        primary: "Juan Rivera",
        secondary: "Miembro · desde sep 2025",
        details: "Membresía ilustrativa del grupo GLUD.",
        status: { label: "Activo", tone: "success" },
        action: "Ver detalle",
      },
      {
        id: "U005",
        primary: "Ana Salcedo",
        secondary: "Miembro · desde ene 2026",
        details: "Membresía ilustrativa del grupo GLUD.",
        status: { label: "Activa", tone: "success" },
        action: "Ver detalle",
      },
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
      { label: "Pases activos", value: "1" },
      { label: "Ingresos hoy", value: "3" },
      { label: "Límite de invitados", value: "1", note: "por miembro" },
      { label: "Por vencer hoy", value: "1" },
    ],
    rows: [
      {
        id: "INV-042",
        primary: "Andrea Torres",
        secondary: "Anfitriona Ana Salcedo · hoy hasta 17:00",
        details: "Pase de muestra con vigencia temporal.",
        status: { label: "Activo", tone: "success" },
        action: "Ver pase",
      },
      {
        id: "INV-041",
        primary: "Felipe Rincón",
        secondary: "Anfitriona Valentina Rojas · ayer 10:00–16:00",
        details: "Pase de muestra finalizado.",
        status: { label: "Finalizado", tone: "info" },
        action: "Ver detalle",
      },
      {
        id: "INV-039",
        primary: "Invitación cancelada",
        secondary: "Anfitrión Juan Rivera · 22 nov",
        details: "Pase de muestra revocado.",
        status: { label: "Revocado", tone: "danger" },
        action: "Ver detalle",
      },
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
      { label: "En revisión", value: "2" },
      { label: "Activas", value: "1" },
      { label: "Observaciones recibidas", value: "1" },
      { label: "Cerradas este período", value: "4" },
    ],
    rows: [
      {
        id: "RC-2026-018",
        primary: "Mateo Cruz",
        secondary: "Devolución pendiente · 23 nov",
        details: "Caso ilustrativo en revisión; requiere análisis humano.",
        status: { label: "En revisión", tone: "warning" },
        action: "Revisar",
      },
      {
        id: "RC-2026-017",
        primary: "Andrea Torres",
        secondary: "Acceso fuera de horario · 22 nov",
        details: "Registro ilustrativo con observación recibida.",
        status: { label: "Observación recibida", tone: "warning" },
        action: "Revisar",
      },
      {
        id: "RC-2026-009",
        primary: "Samuel Díaz",
        secondary: "Equipo devuelto · 5 nov",
        details: "Registro ilustrativo con amonestación activa.",
        status: { label: "Activa", tone: "danger" },
        action: "Ver detalle",
      },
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
      { label: "Por revisar", value: "3" },
      { label: "Préstamos activos", value: "7" },
      { label: "Reservas próximas", value: "4" },
      { label: "Límite por persona", value: "3", note: "préstamos" },
    ],
    rows: [
      {
        id: "PR-203",
        primary: "Préstamo · Cámara web",
        secondary: "Laura Peña · 24 nov, 10:30",
        details: "Solicitud de préstamo ilustrativa.",
        status: { label: "Pendiente", tone: "warning" },
        action: "Revisar",
      },
      {
        id: "RS-119",
        primary: "Reserva · Sala de juntas",
        secondary: "Diego Mora · 25 nov, 14:00",
        details: "Solicitud de reserva ilustrativa.",
        status: { label: "Pendiente", tone: "warning" },
        action: "Revisar",
      },
      {
        id: "PR-202",
        primary: "Préstamo · Kit Arduino",
        secondary: "Paula Gil · 24–26 nov",
        details: "Solicitud de préstamo ilustrativa.",
        status: { label: "Pendiente", tone: "warning" },
        action: "Revisar",
      },
    ],
    actionFields: ["Tipo de solicitud", "Recurso o espacio", "Fecha y hora"],
  },
};

export const WORKSPACE_NAV: { href: string; label: string; section: WorkspaceSection }[] = [
  { href: "/resumen", label: "Resumen", section: "resumen" },
  { href: "/inventario", label: "Inventario", section: "inventario" },
  { href: "/miembros", label: "Miembros", section: "miembros" },
  { href: "/invitados", label: "Invitados", section: "invitados" },
  { href: "/convivencia", label: "Convivencia", section: "convivencia" },
  { href: "/solicitudes", label: "Solicitudes", section: "solicitudes" },
];

export const DEMO_QR_VALUE = "COWORKING-UD-DEMO-NO-VALIDO";
