const dateTimeFormatter = new Intl.DateTimeFormat("es-CO", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const dateFormatter = new Intl.DateTimeFormat("es-CO", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function formatIncidentDateTime(value: string): string {
  return dateTimeFormatter.format(new Date(value));
}

export function formatIncidentDate(value: string): string {
  return dateFormatter.format(new Date(value));
}
