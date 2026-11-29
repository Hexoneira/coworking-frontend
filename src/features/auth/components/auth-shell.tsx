import Image from "next/image";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { BrandPanel } from "./brand-panel";

export function AuthShell({
  variant,
  children,
}: Readonly<{
  variant: "login" | "change";
  children?: ReactNode;
}>) {
  return (
    <div className="flex min-h-dvh flex-col bg-cud-bg text-cud-text">
      <header className="mx-auto flex w-full max-w-[1280px] flex-col items-start gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-4 lg:px-12">
        <div className="rounded-sm bg-cud-paper p-5">
          <Image
            src="/brand/logo-principal.svg"
            alt="Coworking-UD — Sistema de espacios y recursos compartidos"
            width={150}
            height={139}
            className="h-auto w-[150px]"
            priority
          />
        </div>
        <div className="self-start sm:self-auto">
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-[1280px] flex-1 grid-cols-1 content-start gap-y-12 px-4 pb-12 pt-6 sm:gap-y-16 sm:px-8 sm:pt-10 xl:grid-cols-12 xl:items-center xl:gap-x-10 xl:gap-y-0 xl:px-12 xl:py-16">
        <div className="order-1 min-w-0 xl:col-span-5 xl:col-start-8 xl:row-start-1">
          {children}
        </div>
        <BrandPanel
          variant={variant}
          className="order-2 min-w-0 xl:col-span-6 xl:col-start-1 xl:row-start-1"
        />
      </main>
      <footer className="border-t border-cud-border">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
          <p className="font-mono text-xs uppercase tracking-[0.1em] text-cud-text-muted">
            Coworking-UD · Sistema de espacios y recursos compartidos
          </p>
        </div>
      </footer>
    </div>
  );
}
