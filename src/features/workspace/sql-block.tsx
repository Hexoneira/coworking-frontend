export function SqlBlock({
  title,
  sql,
  note,
}: Readonly<{ title: string; sql: string; note?: string }>) {
  return (
    <figure className="cud-card min-w-0 p-4 sm:p-5">
      <figcaption className="mb-3 flex items-center justify-between gap-3">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">{title}</span>
        {note ? <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-accent">{note}</span> : null}
      </figcaption>
      <pre className="overflow-x-auto rounded-md bg-cud-hero-bg p-4 font-mono text-xs leading-5 text-cud-hero-text">
        <code>{sql.trim()}</code>
      </pre>
    </figure>
  );
}
