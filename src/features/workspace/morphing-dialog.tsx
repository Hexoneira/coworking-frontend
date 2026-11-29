"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

export function MorphingDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  panelClassName = "",
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  panelClassName?: string;
}>) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className="cud-dialog m-auto max-h-[calc(100dvh-24px)] w-[min(100%-24px,560px)] overflow-y-auto border-0 bg-transparent p-0 text-cud-text"
      onCancel={(event) => {
        event.preventDefault();
        onOpenChange(false);
      }}
      onClose={() => {
        if (open) onOpenChange(false);
      }}
    >
      <button
        type="button"
        aria-label="Cerrar diálogo"
        onClick={() => onOpenChange(false)}
        className="fixed inset-0 z-0 h-full w-full cursor-default"
      />
      <section
        className={`cud-dialog__panel cud-card relative p-5 sm:p-7 ${panelClassName}`.trim()}
      >
        <header className="mb-5 flex items-start justify-between gap-5">
          <div className="space-y-1">
            <h2 id={titleId} className="text-xl font-semibold text-cud-text">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="text-sm leading-6 text-cud-text-muted">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className="flex size-11 shrink-0 items-center justify-center rounded-md border border-cud-border-strong text-cud-text-muted hover:bg-cud-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cud-focus"
            aria-label="Cerrar diálogo"
            onClick={() => onOpenChange(false)}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              className="size-5"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}
