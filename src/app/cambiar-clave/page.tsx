import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { FormSkeleton } from "@/features/auth/components/form-skeleton";

export const metadata: Metadata = {
  title: "Cambiar contraseña",
  description:
    "Crea tu contraseña definitiva para continuar en el tercer piso administrativo de Coworking-UD.",
};

async function ChangePasswordFormLoader({
  searchParams,
}: {
  searchParams: PageProps<"/cambiar-clave">["searchParams"];
}) {
  const { returnUrl } = await searchParams;
  return (
    <ChangePasswordForm returnUrl={typeof returnUrl === "string" ? returnUrl : undefined} />
  );
}

export default function ChangePasswordPage({ searchParams }: PageProps<"/cambiar-clave">) {
  return (
    <AuthShell variant="change">
      <section
        aria-labelledby="change-password-title"
        className="cud-card w-full max-w-[420px] p-6 sm:p-8 lg:mb-7"
      >
        <h1
          id="change-password-title"
          className="text-2xl font-semibold tracking-tight text-cud-text"
        >
          Crea tu contraseña definitiva
        </h1>
        <p className="mt-2 text-sm text-cud-text-muted">
          Tu contraseña actual es temporal. La nueva debe ser distinta de la actual,
          de tu documento y de tu correo.
        </p>
        <Suspense fallback={<FormSkeleton fields={3} />}>
          <ChangePasswordFormLoader searchParams={searchParams} />
        </Suspense>
        <p className="mt-5 text-sm text-cud-text-muted">
          Al cambiarla se cerrarán tus otras sesiones.
        </p>
      </section>
    </AuthShell>
  );
}
