import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { BrandPanel } from "./brand-panel";
import { ModuleStrip } from "./module-strip";

export function AuthShell({
  variant,
  children,
}: Readonly<{
  variant: "login" | "change";
  children: ReactNode;
}>) {
  return (
    <div className="flex min-h-dvh flex-col bg-cud-bg text-cud-text">
      <header className="flex items-center border-b border-cud-border bg-cud-surface px-4 py-3 md:hidden">
        <Image
          src="/brand/logo-horizontal.svg"
          alt="Coworking-UD — Sistema de espacios y recursos compartidos"
          width={180}
          height={40}
          priority
        />
      </header>
      <div
        className="relative flex flex-1 flex-col md:grid md:grid-cols-12"
        style={{ "--access-y": "154px" } as CSSProperties}
      >
        <BrandPanel variant={variant} />
        <ModuleStrip />
        <main className="relative flex flex-1 flex-col px-4 py-8 sm:px-8 md:col-span-6 lg:col-span-7 lg:px-16">
          <div className="absolute right-4 top-4 hidden md:block">
            <ThemeToggle />
          </div>
          <div className="mb-8 hidden md:block">
            <Image
              src="/brand/logo-principal.svg"
              alt="Coworking-UD — Sistema de espacios y recursos compartidos"
              width={132}
              height={122}
              className="dark:hidden"
              priority
            />
            <Image
              src="/brand/logo-inverso.svg"
              alt="Coworking-UD — Sistema de espacios y recursos compartidos"
              width={180}
              height={40}
              className="hidden dark:block"
              priority
            />
          </div>
          <div className="flex flex-1 flex-col lg:justify-end">{children}</div>
        </main>
        <div
          aria-hidden="true"
          data-access-segment="middle"
          className="pointer-events-none absolute bottom-[var(--access-y)] left-[41.6667%] hidden lg:block"
        >
          <div className="h-0 w-16 border-t-2 border-dashed border-cud-accent" />
        </div>
        <div
          aria-hidden="true"
          data-access-segment="card"
          className="pointer-events-none absolute bottom-[var(--access-y)] left-[calc(41.6667%+4rem)] hidden lg:block"
        >
          <div className="h-0 w-8 border-t-2 border-dashed border-cud-accent" />
        </div>
      </div>
      <footer className="flex flex-col gap-3 border-t border-cud-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-cud-text-muted">
          Coworking-UD · Sistema de espacios y recursos compartidos
        </p>
        <div className="sm:hidden">
          <ThemeToggle />
        </div>
      </footer>
    </div>
  );
}
