"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { changePasswordSchema, type ChangePasswordFormValues } from "./schemas";
import { changePassword, type AuthApiClient } from "./services";
import { toAuthErrorView, type AuthErrorView } from "./errors";
import { getSafeReturnUrl } from "./navigation";

export function useChangePasswordForm(options: { returnUrl?: string; client?: AuthApiClient } = {}) {
  const router = useRouter();
  const [serverError, setServerError] = useState<AuthErrorView | null>(null);
  const [completed, setCompleted] = useState(false);

  const form = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmNewPassword: "",
    },
    mode: "onSubmit",
  });

  const clearServerError = () => setServerError(null);

  const submit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      await changePassword(
        {
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        },
        options.client,
      );
      setCompleted(true);
      router.replace(getSafeReturnUrl(options.returnUrl));
      router.refresh();
    } catch (error) {
      setServerError(toAuthErrorView(error));
      form.setFocus("newPassword");
    }
  });

  return {
    form,
    submit,
    serverError,
    clearServerError,
    completed,
    isSubmitting: form.formState.isSubmitting,
  };
}
