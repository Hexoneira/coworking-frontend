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
    <div className="min-h-dvh bg-cud-bg p-0 text-cud-text sm:p-2">
      <div className="mx-auto grid min-h-[100dvh] w-full max-w-[1440px] grid-cols-1 overflow-hidden border-y border-cud-border bg-cud-bg sm:min-h-[calc(100dvh-1rem)] sm:rounded-xl sm:border xl:grid-cols-2">
        <main className="order-1 flex min-h-[620px] min-w-0 flex-col px-5 py-5 sm:px-8 sm:py-8 lg:px-12 xl:order-2 xl:min-h-[calc(100dvh-1rem)] xl:px-12 xl:py-10 2xl:px-16">
          <header className="flex flex-wrap items-center justify-between gap-4">
            <Image
              src="/brand/logo-horizontal.svg"
              alt="Coworking-UD — Sistema de espacios y recursos compartidos"
              width={520}
              height={116}
              className="h-auto w-[180px] shrink-0 dark:hidden"
              priority
            />
            <div className="hidden shrink-0 dark:block">
              <Image
                src="/brand/logo-inverso.svg"
                alt="Coworking-UD — Sistema de espacios y recursos compartidos"
                width={520}
                height={116}
                className="h-auto w-[180px]"
                priority
              />
            </div>
            <ThemeToggle />
          </header>
          <div className="my-auto w-full py-10 xl:py-12">
            <div className="mx-auto w-full max-w-[460px]">{children}</div>
          </div>
          <footer className="border-t border-cud-border pt-4">
            <p className="font-mono text-[11px] leading-5 tracking-wide text-cud-text-muted">
              COWORKING-UD · SISTEMA DE ESPACIOS Y RECURSOS COMPARTIDOS
            </p>
          </footer>
        </main>
        <BrandPanel
          variant={variant}
          className="order-2 min-w-0 xl:order-1"
        />
      </div>
    </div>
  );
}
