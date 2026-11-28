import { z } from "zod";

const documentNumber = z
  .string()
  .trim()
  .min(1, "Ingresa tu documento universitario.")
  .max(32, "El documento no puede superar 32 caracteres.")
  .regex(/^\d+$/, "El documento solo puede contener números.");

const currentPassword = z
  .string()
  .min(1, "Ingresa tu contraseña actual.")
  .max(128, "La contraseña no puede superar 128 caracteres.");

export const loginSchema = z.object({
  documentNumber,
  password: z
    .string()
    .min(1, "Ingresa tu contraseña.")
    .max(128, "La contraseña no puede superar 128 caracteres."),
});

export const changePasswordSchema = z
  .object({
    currentPassword,
    newPassword: z
      .string()
      .min(12, "La nueva contraseña debe tener al menos 12 caracteres.")
      .max(128, "La nueva contraseña no puede superar 128 caracteres."),
    confirmNewPassword: z
      .string()
      .min(1, "Confirma la nueva contraseña.")
      .max(128, "La confirmación no puede superar 128 caracteres."),
  })
  .refine((values) => values.newPassword === values.confirmNewPassword, {
    path: ["confirmNewPassword"],
    message: "Las contraseñas no coinciden.",
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    path: ["newPassword"],
    message: "La nueva contraseña debe ser diferente de la actual.",
  });

export type LoginFormValues = z.infer<typeof loginSchema>;
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
