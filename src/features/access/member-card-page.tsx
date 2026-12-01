"use client";

import { useState, useEffect, useCallback } from "react";
import { QRCodeSVG } from "qrcode.react";
import Image from "next/image";
import Link from "next/link";
import { BrandLogo } from "@/features/workspace/brand-logo";
import { getWorkspaceRoleLabel } from "@/features/workspace/role-label";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { useLogout } from "@/features/auth/use-logout";
import { useWorkspaceSession } from "@/features/workspace/workspace-session-provider";
import { apiClient } from "@/lib/api/client";
import { toast } from "sonner";

interface QRCredential {
  qrToken: string;
  expiresAt: string;
  subjectType: string;
}

export function MemberCredentialCard({
  name,
  groupName,
  role,
  hasActiveMembership,
  qrCredential,
  onRegenerateQR,
  qrLoading,
  timeRemaining,
}: Readonly<{
  name: string;
  groupName: string;
  role: string;
  hasActiveMembership: boolean;
  qrCredential: QRCredential | null;
  onRegenerateQR: () => void;
  qrLoading: boolean;
  timeRemaining: number;
}>) {
  const isExpired = qrCredential ? new Date(qrCredential.expiresAt) < new Date() : true;

  return (
    <article
      aria-label="Carnet digital con credencial QR temporal"
      className="cud-member-card relative isolate overflow-hidden rounded-[var(--cud-radius-lg)] bg-cud-auth-panel p-4 text-cud-hero-text shadow-[var(--cud-shadow-card)] sm:p-6"
    >
      <div
        aria-hidden="true"
        className="cud-auth-grid pointer-events-none absolute bottom-4 right-3 h-40 w-40 opacity-50 sm:bottom-8 sm:right-6 sm:h-56 sm:w-56"
      />
      <div className="relative z-10 flex items-start justify-between gap-3">
        <Image
          src="/brand/logo-inverso.svg"
          alt="Coworking-UD — Sistema de espacios y recursos compartidos"
          width={520}
          height={116}
          className="h-auto w-[150px] sm:w-[180px]"
          priority
        />
        <span className="shrink-0 rounded-full border border-cud-hero-muted/40 px-2.5 py-1 font-mono text-[10px] tracking-wide text-cud-hero-text">
          MIEMBRO
        </span>
      </div>

      <p className="cud-member-period relative z-10 mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-cud-hero-muted sm:mt-6">
        CARNET DIGITAL · PERÍODO 2026-3
      </p>

      <div className="cud-member-identity relative z-10 mt-2">
        <h2 className="break-words text-xl font-semibold leading-tight sm:text-2xl">
          {name}
        </h2>
        <p className="mt-1 text-xs text-cud-hero-muted sm:text-sm">{role}</p>
      </div>

      <div className="cud-member-status relative z-10 mt-3 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-cud-paper px-3 py-1 font-mono text-[10px] text-cud-hero-bg">
          {groupName}
        </span>
        <StatusBadge
          tone={hasActiveMembership ? "success" : "warning"}
          label={hasActiveMembership ? "Membresía activa" : "Membresía por verificar"}
        />
      </div>

      <div className="cud-member-qr-wrap relative z-10 mx-auto mt-3 flex w-fit flex-col items-center rounded-md bg-white p-2.5 sm:mt-5 sm:p-3">
        {hasActiveMembership && qrCredential && !isExpired ? (
          <>
            <QRCodeSVG
              value={qrCredential.qrToken}
              size={192}
              level="M"
              includeMargin
              bgColor="#FFFFFF"
              fgColor="#000000"
              title="Credencial QR temporal — válida 60 segundos, un solo uso"
              className="cud-member-qr"
            />
            <div className="mt-2 text-center">
              <p className="font-mono text-[10px] text-cud-qr-text">
                Expira en {timeRemaining}s
              </p>
              <p className="text-[9px] text-cud-qr-muted">Token opaco · Un solo uso · Sin datos personales</p>
            </div>
          </>
        ) : hasActiveMembership && qrCredential && isExpired ? (
          <div
            role="img"
            aria-label="Credencial QR expirada"
            className="cud-member-qr flex items-center justify-center bg-cud-surface-muted p-4 text-center font-mono text-[10px] text-cud-text-muted"
          >
            Credencial expirada
            <Button variant="secondary" size="sm" className="mt-2" onClick={onRegenerateQR} disabled={qrLoading}>
              {qrLoading ? "Generando..." : "Generar nueva"}
            </Button>
          </div>
        ) : hasActiveMembership ? (
          <div
            role="img"
            aria-label="Generando credencial QR"
            className="cud-member-qr flex items-center justify-center bg-cud-surface-muted p-4 text-center font-mono text-[10px] text-cud-text-muted"
          >
            {qrLoading ? "Generando credencial..." : (
              <>
                Sin credencial activa
                <Button variant="secondary" size="sm" className="mt-2" onClick={onRegenerateQR} disabled={qrLoading}>
                  {qrLoading ? "Generando..." : "Generar credencial"}
                </Button>
              </>
            )}
          </div>
        ) : (
          <div
            role="img"
            aria-label="Código QR no disponible porque la membresía está inactiva"
            className="cud-member-qr flex items-center justify-center bg-cud-surface-muted p-4 text-center font-mono text-[10px] text-cud-text-muted"
          >
            Sin credencial activa
          </div>
        )}
      </div>

      <p className="relative z-10 mt-2 text-center font-mono text-[9px] uppercase tracking-[0.1em] text-cud-hero-text sm:mt-3 sm:text-[10px]">
        CREDENCIAL QR TEMPORAL · 60s · UN SOLO USO
      </p>
      <p className="cud-member-secondary relative z-10 mt-1 text-center text-xs text-cud-hero-muted">
        Presenta este QR en el punto de acceso para registrar tu ingreso o salida
      </p>
    </article>
  );
}

export function MemberCardPage() {
  const { session } = useWorkspaceSession();
  const { submit: logout, isPending: isLoggingOut } = useLogout();
  const fullName = `${session.user.firstName} ${session.user.lastName}`;
  const membership = session.memberships.find(
    (item) => item.groupId === session.user.primaryGroupId && item.status === "ACTIVE",
  );
  const role = getWorkspaceRoleLabel(session, membership, "Miembro de la comunidad");

  const [qrCredential, setQrCredential] = useState<QRCredential | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const generateQR = useCallback(async () => {
    if (!session.user.active) return;
    const memberships = session.memberships;
    const hasActiveMembership = memberships.some((m) => m.status === "ACTIVE");
    if (!hasActiveMembership) return;

    setQrLoading(true);
    try {
      const res = await apiClient.post("/users/me/access-credential", {
        idempotencyOperation: `generateQR-${session.user.id}`,
      });
      setQrCredential(res);
      setCountdown(60);
    } catch {
      toast.error("No se pudo generar la credencial QR");
    } finally {
      setQrLoading(false);
    }
  }, [session.user.id, session.user.active, session.memberships]);

  useEffect(() => {
    if (session.user.active && membership?.status === "ACTIVE") {
      async function load(): Promise<void> {
        await generateQR();
      }
      void load();
    }
  }, [session.user.active, membership?.status, generateQR]);

  useEffect(() => {
    if (countdown > 0) {
      const timer = setInterval(() => {
        setCountdown((c) => Math.max(0, c - 1));
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [countdown]);

  const handleRegenerateQR = () => {
    setQrCredential(null);
    generateQR();
  };

  return (
    <div className="cud-carnet-page min-h-[100svh] overflow-x-clip bg-cud-bg text-cud-text">
      <a
        href="#carnet-main"
        className="sr-only z-50 rounded bg-cud-surface px-4 py-3 text-cud-text focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Saltar al contenido
      </a>
      <header className="flex h-14 items-center justify-between gap-3 border-b border-cud-border bg-cud-surface px-4 sm:h-[68px] sm:px-8">
        <BrandLogo width={190} priority />
        <div className="flex items-center gap-2">
          <span className="hidden font-mono text-[10px] uppercase tracking-wider text-cud-text-muted sm:block">
            {fullName}
          </span>
          <Button
            variant="secondary"
            className="!h-12 !min-h-12 !w-12 !shrink-0 !p-0"
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            disabled={isLoggingOut}
            onClick={() => void logout()}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-5"
            >
              <path d="M10 17l5-5-5-5M15 12H3m9-7h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-6" />
            </svg>
          </Button>
          <ThemeToggle />
        </div>
      </header>

      <main
        id="carnet-main"
        className="cud-carnet-main mx-auto flex w-full max-w-[1180px] flex-col justify-center px-4 py-3 sm:px-8 sm:py-5"
      >
        <div className="cud-carnet-layout grid min-h-0 items-center gap-3 sm:gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(380px,0.8fr)] lg:gap-12">
          <section className="cud-carnet-intro order-1 min-w-0">
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-cud-text-muted sm:text-[10px]">
              TU ESPACIO · TU COMUNIDAD
            </p>
            <h1 className="mt-1 text-[25px] font-semibold leading-tight tracking-tight text-cud-text sm:mt-2 sm:text-4xl">
              Hola, {session.user.firstName}.
            </h1>
            <p className="cud-carnet-description mt-1 max-w-[440px] text-xs leading-5 text-cud-text-muted sm:mt-3 sm:text-base sm:leading-7">
              Tu carnet te identifica en el tercer piso. El código QR temporal
              se genera al momento y expira en 60 segundos.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 lg:mt-5">
              <StatusBadge
                tone={membership ? "success" : "warning"}
                label={membership ? "Membresía activa" : "Consulta tu membresía"}
              />
              <span className="font-mono text-[9px] uppercase tracking-wide text-cud-text-muted sm:text-[10px]">
                PERÍODO 2026-3
              </span>
            </div>
            <div className="cud-carnet-actions mt-3 hidden grid-cols-2 gap-2 lg:mt-6 lg:flex">
              <Link href="/prestamos" className="cud-button cud-button--primary w-full px-2 text-xs sm:text-sm lg:w-auto lg:px-4">
                Solicitar recurso
              </Link>
              <Link href="/invitados" className="cud-button cud-button--secondary w-full px-2 text-xs sm:text-sm lg:w-auto lg:px-4">
                Invitar persona
              </Link>
            </div>
            <div className="cud-carnet-guidance mt-3 hidden border-t border-cud-border pt-3 lg:block">
              <p className="font-mono text-[10px] uppercase tracking-wide text-cud-text">
                Acceso con trazabilidad
              </p>
              <p className="mt-1 max-w-[420px] text-sm leading-6 text-cud-text-muted">
                El QR temporal lo emite el servicio y solo contiene un token opaco;
                nunca datos personales. Expira a los 60 segundos y es de un solo uso.
              </p>
            </div>
          </section>

          <div className="cud-carnet-card order-2 min-w-0">
            <MemberCredentialCard
              name={fullName}
              groupName={membership?.groupName ?? "Grupo por verificar"}
              role={role}
              hasActiveMembership={Boolean(membership && session.user.active)}
              qrCredential={qrCredential}
              onRegenerateQR={handleRegenerateQR}
              qrLoading={qrLoading}
              timeRemaining={countdown}
            />
          </div>
          <div className="cud-carnet-mobile-actions order-3 grid grid-cols-2 gap-2 lg:hidden">
            <Link href="/prestamos" className="cud-button cud-button--primary w-full whitespace-nowrap px-1 text-[11px] sm:px-2 sm:text-sm">
              Solicitar recurso
            </Link>
            <Link href="/invitados" className="cud-button cud-button--secondary w-full whitespace-nowrap px-1 text-[11px] sm:px-2 sm:text-sm">
              Invitar persona
            </Link>
          </div>
        </div>

        <p
          role="note"
          className="cud-carnet-footnote mt-2 text-center font-mono text-[9px] leading-4 text-cud-text-muted sm:mt-4 sm:text-[10px]"
        >
          QR TEMPORAL · 60s · UN SOLO USO · SIN DATOS PERSONALES
        </p>
      </main>

    </div>
  );
}
