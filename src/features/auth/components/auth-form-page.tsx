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
    title: "Qué bueno tenerte aquí.",
    eyebrow: "ACCESO A LA COMUNIDAD",
    description:
      "Ingresa con tu documento universitario y la contraseña asignada por administración.",
    note: "¿Olvidaste la contraseña? Contacta a administración.",
    footer: "El acceso lo crea administración. No hay registro público.",
    fields: 2 as const,
  },
  change: {
    title: "Crea tu contraseña definitiva",
    eyebrow: "SEGURIDAD DE LA CUENTA · COWORKING-UD",
    description:
      "Tu contraseña actual es temporal. La nueva debe ser distinta de la actual, de tu documento y de tu correo.",
    note: "Al cambiarla se cerrarán tus otras sesiones.",
    footer: "",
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
        className="w-full max-w-[460px]"
      >
        <p className="mb-2 font-mono text-xs font-medium uppercase tracking-[0.16em] text-cud-text-muted">
          {copy.eyebrow}
        </p>
        <h1
          id={`${variant}-title`}
          className="text-3xl font-semibold leading-[1.15] tracking-tight text-cud-text sm:text-[2.25rem]"
        >
          {copy.title}
        </h1>
        <p className="mt-3 text-base leading-6 text-cud-text-muted">
          {copy.description}
        </p>
        <Suspense fallback={<FormSkeleton fields={copy.fields} />}>
          <AuthFormLoader variant={variant} searchParams={searchParams} />
        </Suspense>
        <p className="mt-6 text-sm leading-5 text-cud-text-muted">
          {copy.note}
        </p>
        {copy.footer ? (
          <p className="mt-8 border-t border-cud-border pt-4 font-mono text-[11px] leading-5 text-cud-text-muted">
            {copy.footer}
          </p>
        ) : null}
      </section>
    </AuthShell>
  );
}
