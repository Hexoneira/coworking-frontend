import type { Metadata } from "next";
import { AuthFormPage } from "@/features/auth/components/auth-form-page";

export const metadata: Metadata = {
  title: "Cambiar contraseña",
  description:
    "Crea tu contraseña definitiva para continuar en el tercer piso administrativo de Coworking-UD.",
};

export default function ChangePasswordPage({
  searchParams,
}: PageProps<"/cambiar-clave">) {
  return <AuthFormPage variant="change" searchParams={searchParams} />;
}
