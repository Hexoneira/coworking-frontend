"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";

export function useDemoAction<T>() {
  const [dialog, setDialog] = useState<T | null>(null);

  function close(): void {
    setDialog(null);
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    toast.info("Vista de muestra", {
      description: "No se envió al servicio ni se guardaron cambios.",
    });
    close();
  }

  return { dialog, setDialog, close, submit };
}
