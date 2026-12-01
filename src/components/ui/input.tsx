import type { InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { useId } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helperText?: string;
  error?: string;
  trailing?: ReactNode;
  ref?: Ref<HTMLInputElement>;
  as?: "input" | "textarea" | "select";
  rows?: number;
  children?: ReactNode;
}

export function Input({
  label,
  helperText,
  error,
  trailing,
  id,
  ref,
  className = "",
  as = "input",
  rows,
  children,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const helperId = `${inputId}-helper`;
  const errorId = `${inputId}-error`;

  const describedBy = [
    error ? errorId : null,
    helperText ? helperId : null,
  ]
    .filter(Boolean)
    .join(" ");

  const fieldClass = [
    "cud-field",
    trailing ? "cud-field--trailing" : null,
    className || null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={inputId}
        className="text-base font-medium text-cud-text"
      >
        {label}
      </label>
      <div className="relative">
        {as === "textarea" ? (
          <textarea
            id={inputId}
            aria-invalid={error ? "true" : undefined}
            aria-describedby={describedBy || undefined}
            className={fieldClass}
            rows={rows}
            {...(props as unknown as TextareaHTMLAttributes<HTMLTextAreaElement>)}
          />
        ) : as === "select" ? (
          <select
            id={inputId}
            aria-invalid={error ? "true" : undefined}
            aria-describedby={describedBy || undefined}
            className={fieldClass}
            {...(props as unknown as SelectHTMLAttributes<HTMLSelectElement>)}
          >
            {children}
          </select>
        ) : (
          <input
            id={inputId}
            ref={ref}
            aria-invalid={error ? "true" : undefined}
            aria-describedby={describedBy || undefined}
            className={fieldClass}
            {...props}
          />
        )}
        {trailing ? (
          <div className="absolute inset-y-0 right-0 flex items-center justify-center">
            {trailing}
          </div>
        ) : null}
      </div>
      {helperText ? (
        <p id={helperId} className="text-sm leading-5 text-cud-text-muted">
          {helperText}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-cud-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
