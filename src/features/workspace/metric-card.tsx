export function WorkspaceMetricCard({
  label,
  value,
  note,
}: Readonly<{ label: string; value: string | number; note?: string }>) {
  return (
    <article className="cud-card min-w-0 p-4 sm:p-5">
      <p className="text-xs text-cud-text-muted">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-cud-text">{value}</p>
      {note ? <p className="mt-1 font-mono text-[10px] text-cud-text-muted">{note}</p> : null}
    </article>
  );
}
