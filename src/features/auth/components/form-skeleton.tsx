export function FormSkeleton({ fields = 2 }: Readonly<{ fields?: 2 | 3 }>) {
  const fieldIds = ["first-field", "second-field", "third-field"].slice(0, fields);

  return (
    <div className="mt-6 flex flex-col gap-5" role="status" aria-live="polite">
      {fieldIds.map((fieldId) => (
        <div key={fieldId} className="flex flex-col gap-1.5" aria-hidden="true">
          <div className="h-4 w-32 rounded bg-cud-surface-muted" />
          <div className="h-[52px] w-full rounded-[6px] bg-cud-surface-muted" />
        </div>
      ))}
      <div
        className="mt-1 h-12 w-full rounded-[6px] bg-cud-surface-muted sm:w-[184px]"
        aria-hidden="true"
      />
      <span className="sr-only">Cargando formulario...</span>
    </div>
  );
}
