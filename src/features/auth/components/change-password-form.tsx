"use client";

import { useChangePasswordForm } from "../use-change-password-form";
import { Button } from "@/components/ui/button";
import { PasswordField } from "./password-field";
import { ServerErrorAlert } from "./server-error-alert";

export function ChangePasswordForm({ returnUrl }: { returnUrl?: string }) {
  const { form, submit, serverError, isSubmitting } = useChangePasswordForm({ returnUrl });
  const { errors } = form.formState;

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-busy={isSubmitting}
      className="mt-6 flex flex-col gap-5"
    >
      {serverError ? <ServerErrorAlert error={serverError} /> : null}
      <PasswordField
        label="Contraseña actual"
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...form.register("currentPassword")}
      />
      <PasswordField
        label="Nueva contraseña"
        autoComplete="new-password"
        helperText="Entre 12 y 128 caracteres."
        error={errors.newPassword?.message}
        {...form.register("newPassword")}
      />
      <PasswordField
        label="Confirmar nueva contraseña"
        autoComplete="new-password"
        error={errors.confirmNewPassword?.message}
        {...form.register("confirmNewPassword")}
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
        {isSubmitting ? "Guardando..." : "Guardar nueva contraseña"}
      </Button>
      <p role="status" aria-live="polite" className="sr-only">
        {isSubmitting ? "Guardando tu nueva contraseña..." : ""}
      </p>
    </form>
  );
}
