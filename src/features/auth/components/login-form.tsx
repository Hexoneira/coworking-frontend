"use client";

import { useLoginForm } from "../use-login-form";
import { Input } from "@/components/ui/input";
import { AuthSubmitButton } from "./auth-submit-button";
import { PasswordField } from "./password-field";
import { ServerErrorAlert } from "./server-error-alert";

export function LoginForm({ returnUrl }: Readonly<{ returnUrl?: string }>) {
  const { form, submit, serverError, isSubmitting } = useLoginForm({ returnUrl });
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
      <Input
        label="Documento o código universitario"
        helperText="Usa el dato asignado por administración."
        error={errors.documentNumber?.message}
        inputMode="text"
        autoComplete="username"
        {...form.register("documentNumber")}
      />
      <PasswordField
        label="Contraseña"
        autoComplete="current-password"
        error={errors.password?.message}
        {...form.register("password")}
      />
      <AuthSubmitButton
        isSubmitting={isSubmitting}
        idleLabel="Ingresar a mi espacio"
        pendingLabel="Ingresando..."
        statusMessage="Validando tus datos..."
      />
    </form>
  );
}
