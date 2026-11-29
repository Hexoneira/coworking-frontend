"use client";

import { useLoginForm } from "../use-login-form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PasswordField } from "./password-field";
import { ServerErrorAlert } from "./server-error-alert";

export function LoginForm({ returnUrl }: { returnUrl?: string }) {
  const { form, submit, serverError, isSubmitting } = useLoginForm({ returnUrl });
  const { errors } = form.formState;

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-busy={isSubmitting}
      className="mt-6 flex flex-col gap-5"
    >
      {serverError ? <ServerErrorAlert error={serverError} /> : null}
      <Input
        label="Documento universitario"
        helperText="Solo números. El acceso lo asigna administración; no hay registro público."
        error={errors.documentNumber?.message}
        inputMode="numeric"
        autoComplete="username"
        {...form.register("documentNumber")}
      />
      <PasswordField
        label="Contraseña"
        autoComplete="current-password"
        error={errors.password?.message}
        {...form.register("password")}
      />
      <Button
        type="submit"
        variant="primary"
        disabled={isSubmitting}
        className="mt-1 w-full"
        data-access-target
      >
        {isSubmitting ? (
          <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle
              cx="12"
              cy="12"
              r="9"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="42"
              strokeDashoffset="14"
            />
          </svg>
        ) : null}
        {isSubmitting ? "Ingresando..." : "Ingresar a mi espacio"}
      </Button>
      <p role="status" aria-live="polite" className="sr-only">
        {isSubmitting ? "Validando tus datos..." : ""}
      </p>
    </form>
  );
}
