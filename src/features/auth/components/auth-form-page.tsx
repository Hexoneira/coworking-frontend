import { Suspense } from "react";
import { AuthShell } from "./auth-shell";
import { ChangePasswordForm } from "./change-password-form";
import { FormSkeleton } from "./form-skeleton";
import { LoginForm } from "./login-form";

type AuthVariant = "login" | "change";
type AuthSearchParams = Promise<{
  returnUrl?: string | string[] | undefined;
}>;

const COPY = {
  login: {
    title: "Acceso al tercer piso",
    description:
      "Ingresa con tu documento universitario y la contraseña asignada por administración.",
    note: "¿Olvidaste la contraseña? Contacta a administración.",
    fields: 2 as const,
  },
  change: {
    title: "Crea tu contraseña definitiva",
    description:
      "Tu contraseña actual es temporal. La nueva debe ser distinta de la actual, de tu documento y de tu correo.",
    note: "Al cambiarla se cerrarán tus otras sesiones.",
    fields: 3 as const,
  },
} as const;

async function AuthFormLoader({
  variant,
  searchParams,
}: Readonly<{
  variant: AuthVariant;
  searchParams: AuthSearchParams;
}>) {
  const { returnUrl } = await searchParams;
  const safeReturnUrl = typeof returnUrl === "string" ? returnUrl : undefined;

  if (variant === "login") {
    return <LoginForm returnUrl={safeReturnUrl} />;
  }

  return <ChangePasswordForm returnUrl={safeReturnUrl} />;
}

export function AuthFormPage({
  variant,
  searchParams,
}: Readonly<{
  variant: AuthVariant;
  searchParams: AuthSearchParams;
}>) {
  const copy = COPY[variant];

  return (
    <AuthShell variant={variant}>
      <section
        aria-labelledby={`${variant}-title`}
        className="cud-card w-full max-w-[420px] p-6 sm:p-8 lg:mb-7"
      >
        <h1
          id={`${variant}-title`}
          className="text-2xl font-semibold tracking-tight text-cud-text"
        >
          {copy.title}
        </h1>
        <p className="mt-2 text-sm text-cud-text-muted">{copy.description}</p>
        <Suspense fallback={<FormSkeleton fields={copy.fields} />}>
          <AuthFormLoader variant={variant} searchParams={searchParams} />
        </Suspense>
        <p className="mt-5 text-sm text-cud-text-muted">{copy.note}</p>
      </section>
    </AuthShell>
  );
}
