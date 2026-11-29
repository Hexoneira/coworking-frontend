"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Button } from "@/components/ui/button";
import { useLogout } from "@/features/auth/use-logout";
import { WORKSPACE_NAV } from "./demo-data";
import { MorphingDialog } from "./morphing-dialog";
import { isWorkspaceAdministrator } from "./routing";
import { useWorkspaceSession } from "./workspace-session-provider";

function Initials({ name }: Readonly<{ name: string }>) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function WorkspaceNavigation({
  onNavigate,
}: Readonly<{ onNavigate?: () => void }>) {
  const pathname = usePathname();
  const { session } = useWorkspaceSession();
  const navigation = isWorkspaceAdministrator(session) ? WORKSPACE_NAV : [];

  return (
    <nav aria-label="Espacio de trabajo" className="space-y-1">
      {navigation.map((item, index) => {
        const active = pathname === item.href;
        const groupLabel = index === 0 ? "ESPACIO DE TRABAJO" : null;

        return (
          <div key={item.href}>
            {groupLabel ? (
              <p className="mb-3 mt-2 px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-cud-hero-muted">
                {groupLabel}
              </p>
            ) : null}
            {index === 4 ? (
              <p className="mb-2 mt-7 px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-cud-hero-muted">
                GESTIÓN
              </p>
            ) : null}
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={`flex min-h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cud-focus ${
                active
                  ? "bg-cud-paper font-semibold text-cud-brand"
                  : "text-cud-hero-text hover:bg-white/10"
              }`}
            >
              <span aria-hidden="true" className="w-5 text-center font-mono text-xs">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span>{item.label}</span>
            </Link>
          </div>
        );
      })}
      <Link
        href="/carnet"
        aria-current={pathname === "/carnet" ? "page" : undefined}
        onClick={onNavigate}
        className={`mt-7 flex min-h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cud-focus ${
          pathname === "/carnet"
            ? "bg-cud-paper font-semibold text-cud-brand"
            : "text-cud-hero-text hover:bg-white/10"
        }`}
      >
        <span aria-hidden="true" className="w-5 text-center font-mono text-xs">
          ID
        </span>
        <span>Mi carnet</span>
      </Link>
    </nav>
  );
}

export function WorkspaceShell({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { session } = useWorkspaceSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const { submit: logout, isPending: isLoggingOut } = useLogout();
  const fullName = `${session.user.firstName} ${session.user.lastName}`;
  const primaryMembership = session.memberships.find(
    (membership) => membership.groupId === session.user.primaryGroupId,
  );
  const roleLabel =
    session.user.globalRole === "GLOBAL_ADMIN"
      ? "Administración global"
      : primaryMembership?.groupRole === "GROUP_ADMIN"
        ? "Administración de grupo"
        : "Miembro";

  return (
    <div className="min-h-dvh bg-cud-bg text-cud-text lg:flex">
      <a
        href="#workspace-main"
        className="sr-only z-50 rounded bg-cud-surface px-4 py-3 text-cud-text focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Saltar al contenido
      </a>
      <aside className="hidden w-[248px] shrink-0 flex-col bg-cud-hero-bg px-4 py-6 text-cud-hero-text lg:flex">
        <div className="mb-10 px-3">
          <Image
            src="/brand/logo-inverso.svg"
            alt="Coworking-UD — Sistema de espacios y recursos compartidos"
            width={520}
            height={116}
            className="h-auto w-[180px]"
            priority
          />
        </div>
        <WorkspaceNavigation />
        <div className="mt-auto border-t border-white/15 pt-5">
          <div className="flex items-center gap-3 px-2">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-cud-surface-muted font-mono text-xs font-semibold text-cud-text">
              {Initials({ name: fullName })}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{fullName}</span>
              <span className="block truncate font-mono text-[10px] text-cud-hero-muted">
                {roleLabel}
              </span>
            </span>
          </div>
          <Button
            variant="ghost"
            className="mt-3 w-full justify-start text-cud-hero-text hover:bg-white/10"
            disabled={isLoggingOut}
            onClick={() => void logout()}
          >
            Cerrar sesión
          </Button>
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-[68px] items-center justify-between gap-3 border-b border-cud-border bg-cud-surface px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Abrir navegación"
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
              className="flex size-11 shrink-0 items-center justify-center rounded-md border border-cud-border-strong text-cud-text lg:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cud-focus"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                className="size-5"
              >
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
            <div className="hidden min-w-0 items-center gap-2 sm:flex">
              <span className="truncate text-sm text-cud-text">Coworking-UD</span>
              <span aria-hidden="true" className="text-cud-border-strong">/</span>
              <span className="truncate font-mono text-xs text-cud-text-muted">
                {primaryMembership?.groupName ?? "TERCER PISO"}
              </span>
            </div>
            <div className="sm:hidden">
              <Image
                src="/brand/logo-horizontal.svg"
                alt="Coworking-UD"
                width={520}
                height={116}
                className="h-auto w-[154px] dark:hidden"
                priority
              />
              <Image
                src="/brand/logo-inverso.svg"
                alt="Coworking-UD"
                width={520}
                height={116}
                className="hidden h-auto w-[154px] dark:block"
                priority
              />
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <span className="hidden rounded-sm border border-cud-border px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-cud-text-muted md:inline-flex">
              Datos de muestra
            </span>
            <ThemeToggle />
            <div className="hidden items-center gap-2 sm:flex">
              <span className="flex size-9 items-center justify-center rounded-full bg-cud-surface-muted font-mono text-[11px] font-semibold text-cud-text">
                {Initials({ name: fullName })}
              </span>
              <span className="hidden max-w-[170px] sm:block">
                <span className="block truncate text-xs font-semibold text-cud-text">
                  {fullName}
                </span>
                <span className="block truncate font-mono text-[10px] text-cud-text-muted">
                  {roleLabel}
                </span>
              </span>
            </div>
          </div>
        </header>

        <main
          id="workspace-main"
          className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
        >
          {children}
        </main>
      </div>

      <MorphingDialog
        open={menuOpen}
        onOpenChange={setMenuOpen}
        title="Navegación"
        description="Elige una sección del espacio de trabajo."
        panelClassName="border-0 bg-cud-hero-bg text-cud-hero-text"
      >
        <WorkspaceNavigation onNavigate={() => setMenuOpen(false)} />
        <Button
          variant="secondary"
          className="mt-6 w-full border-white/30 text-cud-hero-text"
          disabled={isLoggingOut}
          onClick={() => void logout()}
        >
          Cerrar sesión
        </Button>
      </MorphingDialog>
    </div>
  );
}
