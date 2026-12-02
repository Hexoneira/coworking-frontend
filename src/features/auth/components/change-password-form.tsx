"use client";

import { useChangePasswordForm } from "../use-change-password-form";
import { AuthSubmitButton } from "./auth-submit-button";
import { PasswordField } from "./password-field";
import { ServerErrorAlert } from "./server-error-alert";

export function ChangePasswordForm({ returnUrl }: Readonly<{ returnUrl?: string }>) {
  const { form, submit, serverError, isSubmitting } = useChangePasswordForm({ returnUrl });
  const { errors } = form.formState;

  return (
    <form
      onSubmit={submit}
      method="post"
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
      <AuthSubmitButton
        isSubmitting={isSubmitting}
        idleLabel="Guardar nueva contraseña"
        pendingLabel="Guardando..."
        statusMessage="Guardando tu nueva contraseña..."
      />
    </form>
  );
}
