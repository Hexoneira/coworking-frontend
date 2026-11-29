"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema } from "./schemas";
import { login, type AuthApiClient, type AuthSession } from "./services";
import { toAuthErrorView, type AuthErrorView } from "./errors";
import { getSafeReturnUrl, PASSWORD_CHANGE_PATH } from "./navigation";
import type { LoginFormValues } from "./schemas";

export function useLoginForm(options: { returnUrl?: string; client?: AuthApiClient } = {}) {
  const router = useRouter();
  const [serverError, setServerError] = useState<AuthErrorView | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { documentNumber: "", password: "" },
    mode: "onSubmit",
  });

  const clearServerError = () => setServerError(null);

  const submit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      const nextSession = await login(values, options.client);
      setSession(nextSession);
      const destination = nextSession.requiresPasswordChange
        ? PASSWORD_CHANGE_PATH
        : getSafeReturnUrl(options.returnUrl);
      router.replace(destination);
      router.refresh();
    } catch (error) {
      const mapped = toAuthErrorView(error);
      setServerError(mapped);
      if (mapped.code === "INVALID_CREDENTIALS") {
        form.setValue("password", "");
        form.setFocus("password");
      }
    }
  });

  return {
    form,
    submit,
    serverError,
    clearServerError,
    session,
    isSubmitting: form.formState.isSubmitting,
  };
}
