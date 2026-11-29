import type { Metadata } from "next";
import { AuthFormPage } from "@/features/auth/components/auth-form-page";

export const metadata: Metadata = {
  title: "Ingresar",
  description:
    "Acceso al tercer piso administrativo con documento universitario y contraseña asignada por administración.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return <AuthFormPage variant="login" searchParams={searchParams} />;
}
