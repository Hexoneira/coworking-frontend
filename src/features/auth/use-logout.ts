"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { logout, type AuthApiClient } from "./services";
import { toAuthErrorView, type AuthErrorView } from "./errors";

export function useLogout(options: { client?: AuthApiClient } = {}) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<AuthErrorView | null>(null);

  async function submit(): Promise<void> {
    if (isPending) return;
    setIsPending(true);
    setError(null);
    try {
      await logout(options.client);
      router.replace("/login");
      router.refresh();
    } catch (error_) {
      const view = toAuthErrorView(error_);
      setError(view);
      toast.error(view.title, { description: view.description });
    } finally {
      setIsPending(false);
    }
  }

  return { submit, isPending, error };
}
