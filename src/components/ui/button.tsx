import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "outline";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "default" | "sm";
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "cud-button--primary",
  accent: "cud-button--accent",
  secondary: "cud-button--secondary",
  ghost: "cud-button--ghost",
  outline: "cud-button--secondary",
};

export function Button({
  variant = "primary",
  size = "default",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  const sizeClass = size === "sm" ? "min-h-9 px-3 text-xs" : "";
  return (
    <button
      type={type}
      className={`cud-button ${VARIANT_CLASS[variant]} ${sizeClass} ${className}`.trim()}
      {...props}
    />
  );
}
