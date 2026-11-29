import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { LoginForm } from "@/features/auth/components/login-form";
import { FormSkeleton } from "@/features/auth/components/form-skeleton";

export const metadata: Metadata = {
  title: "Ingresar",
  description:
    "Acceso al tercer piso administrativo con documento universitario y contraseña asignada por administración.",
};

async function LoginFormLoader({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"];
}) {
  const { returnUrl } = await searchParams;
  return <LoginForm returnUrl={typeof returnUrl === "string" ? returnUrl : undefined} />;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell variant="login">
      <section
        aria-labelledby="login-title"
        className="cud-card w-full max-w-[420px] p-6 sm:p-8 lg:mb-7"
      >
        <h1 id="login-title" className="text-2xl font-semibold tracking-tight text-cud-text">
          Acceso al tercer piso
        </h1>
        <p className="mt-2 text-sm text-cud-text-muted">
          Ingresa con tu documento universitario y la contraseña asignada por administración.
        </p>
        <Suspense fallback={<FormSkeleton fields={2} />}>
          <LoginFormLoader searchParams={searchParams} />
        </Suspense>
        <p className="mt-5 text-sm text-cud-text-muted">
          ¿Olvidaste la contraseña? Contacta a administración.
        </p>
      </section>
    </AuthShell>
  );
}
