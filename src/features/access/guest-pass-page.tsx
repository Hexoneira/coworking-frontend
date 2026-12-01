"use client";

import { useState, useEffect, useCallback } from "react";
import { QRCodeSVG } from "qrcode.react";
import { BrandLogo } from "@/features/workspace/brand-logo";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface GuestPassData {
  guestName: string;
  spaceName: string;
  hostName: string;
  hostGroup: string;
  validUntil: string;
}

interface QRCredential {
  qrToken: string;
  expiresAt: string;
  subjectType: string;
}

export function GuestPassPage() {
  const [guestPassData, setGuestPassData] = useState<GuestPassData | null>(null);
  const [qrCredential, setQrCredential] = useState<QRCredential | null>(null);
  const [loading, setLoading] = useState(true);
  const [qrLoading, setQrLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [token, setToken] = useState("");

  const fetchGuestPass = useCallback(async (passToken: string) => {
    try {
      const res = await fetch("/api/v1/guest-pass", {
        headers: {
          Authorization: `Bearer ${passToken}`,
          Accept: "application/json",
        },
        credentials: "omit",
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error("Pase inválido");
      }
      const data = await res.json();
      setGuestPassData(data);
    } catch {
      toast.error("Pase de invitado inválido o expirado");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    async function load(): Promise<void> {
      if (typeof window === "undefined") return;
      const hash = window.location.hash.slice(1);
      if (hash) {
        setToken(hash);
        await fetchGuestPass(hash);
      } else {
        setLoading(false);
      }
    }
    void load();
  }, [fetchGuestPass]);

  const generateQR = useCallback(async () => {
    if (!token) return;
    setQrLoading(true);
    try {
      const res = await fetch("/api/v1/guest-pass/access-credential", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        credentials: "omit",
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error("No se pudo generar credencial");
      }
      const data = await res.json();
      setQrCredential(data);
      setCountdown(60);
    } catch {
      toast.error("No se pudo generar el QR");
    } finally {
      setQrLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (countdown > 0) {
      const timer = setInterval(() => {
        setCountdown((c) => Math.max(0, c - 1));
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [countdown]);

  const formatDateTime = (iso: string) => {
    return new Date(iso).toLocaleString("es-CO", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const isExpired = qrCredential ? new Date(qrCredential.expiresAt) < new Date() : true;

  if (loading) {
    return (
      <div className="cud-guest-pass-page min-h-[100svh] bg-cud-bg text-cud-text flex items-center justify-center px-4">
        <div className="animate-pulse space-y-4 w-full max-w-md">
          <div className="h-8 bg-cud-surface-muted rounded" />
          <div className="h-32 bg-cud-surface-muted rounded" />
          <div className="h-8 bg-cud-surface-muted rounded" />
          <div className="h-8 bg-cud-surface-muted rounded" />
        </div>
      </div>
    );
  }

  if (!guestPassData) {
    return (
      <div className="cud-guest-pass-page min-h-[100svh] bg-cud-bg text-cud-text flex items-center justify-center px-4">
        <div className="text-center max-w-md">
          <svg className="mx-auto h-16 w-16 text-cud-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          <h1 className="mt-4 text-xl font-semibold text-cud-text">Pase no encontrado</h1>
          <p className="mt-2 text-sm text-cud-text-muted">
            El enlace de acceso es inválido o ha expirado. Solicita al anfitrión que te envíe un nuevo pase.
          </p>
        </div>
      </div>
    );
  }

  const validUntilDate = new Date(guestPassData.validUntil);
  const isPassExpired = validUntilDate < new Date();

  return (
    <div className="cud-guest-pass-page min-h-[100svh] bg-cud-bg text-cud-text">
      <header className="border-b border-cud-border bg-cud-surface">
        <div className="mx-auto max-w-md px-4 py-4">
          <BrandLogo width={160} />
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 py-6 sm:py-8">
        <article className="cud-guest-pass-card bg-cud-auth-panel rounded-xl p-6 shadow-[var(--cud-shadow-card)]">
          <div className="text-center mb-6">
            <div className="mx-auto w-20 h-20 rounded-full bg-cud-primary/10 flex items-center justify-center text-cud-primary">
              <svg className="h-10 w-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
              </svg>
            </div>
            <h1 className="mt-4 text-2xl font-semibold text-cud-text">Pase de invitado</h1>
            <p className="mt-1 text-sm text-cud-text-muted">{guestPassData.spaceName}</p>
          </div>

          <div className="space-y-4 mb-6">
            <div className="rounded-lg bg-cud-surface-muted p-4">
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-cud-text-muted">Invitado</dt>
                  <dd className="font-medium text-cud-text">{guestPassData.guestName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-cud-text-muted">Anfitrión</dt>
                  <dd className="font-medium text-cud-text">{guestPassData.hostName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-cud-text-muted">Grupo</dt>
                  <dd className="font-medium text-cud-text">{guestPassData.hostGroup}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-cud-text-muted">Válido hasta</dt>
                  <dd className="font-medium text-cud-text">{formatDateTime(guestPassData.validUntil)}</dd>
                </div>
              </dl>
            </div>

            {isPassExpired && (
              <div className="rounded-lg bg-cud-error/10 border border-cud-error/30 p-4 text-center text-cud-error">
                <p className="font-medium">Este pase ha expirado</p>
                <p className="text-sm mt-1">Contacta a tu anfitrión para renovar o crear un nuevo pase</p>
              </div>
            )}
          </div>

          <div className="rounded-lg bg-white p-4 text-center">
            {qrCredential && !isExpired ? (
              <>
                <QRCodeSVG
                  value={qrCredential.qrToken}
                  size={200}
                  level="M"
                  includeMargin
                  bgColor="#FFFFFF"
                  fgColor="#000000"
                  title="Credencial QR temporal para ingreso/salida"
                  className="mx-auto"
                />
                <div className="mt-3 space-y-1">
                  <p className="font-mono text-sm text-cud-text">
                    Expira en {countdown}s
                  </p>
                  <p className="text-xs text-cud-text-muted">
                    Token opaco · 60 segundos · Un solo uso · Sin datos personales
                  </p>
                </div>
              </>
            ) : qrCredential && isExpired ? (
              <div className="flex flex-col items-center justify-center h-48 text-cud-text-muted">
                <p className="font-mono text-sm">Credencial expirada</p>
                <Button variant="secondary" size="sm" className="mt-2" onClick={generateQR} disabled={qrLoading}>
                  {qrLoading ? "Generando..." : "Generar nueva credencial"}
                </Button>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-48 text-cud-text-muted">
                <p className="font-mono text-sm">Sin credencial activa</p>
                <Button variant="secondary" size="sm" className="mt-2" onClick={generateQR} disabled={qrLoading}>
                  {qrLoading ? "Generando..." : "Generar credencial de acceso"}
                </Button>
              </div>
            )}

            <div className="mt-4 pt-4 border-t border-cud-border">
              <p className="text-xs text-cud-text-muted">
                Presenta este QR en el punto de acceso del tercer piso para registrar tu ingreso o salida.
              </p>
            </div>
          </div>

          <div className="mt-6 text-center">
            <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-cud-text-muted">
              PASE DE INVITADO · COWORKING-UD
            </p>
          </div>
        </article>

        <div className="mt-4 text-center text-xs text-cud-text-muted">
          <p>Este pase es personal e intransferible.</p>
          <p>El token se transmite de forma segura en el fragmento de la URL (#token).</p>
        </div>
      </main>
    </div>
  );
}