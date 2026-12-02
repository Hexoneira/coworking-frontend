"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/status-badge";
import { apiClient } from "@/lib/api/client";
import { useWorkspaceSession } from "@/features/workspace/workspace-session-provider";
import { MorphingDialog } from "@/features/workspace/morphing-dialog";
import { toast } from "sonner";
import type { components } from "@/lib/api/schema";

type SubjectType = "MEMBER" | "GUEST";
type AccessDirection = "ENTRY" | "EXIT";

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue: string }>>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats: string[] }): BarcodeDetectorLike;
}

interface AccessEvent {
  accessId: string;
  subjectType: SubjectType;
  subjectId: string;
  displayName: string;
  direction: AccessDirection;
  occurredAt: string;
  entryAt: string | null;
  exitAt: string | null;
  host: {
    id: string;
    displayName: string;
    groupId: string;
  } | null;
}

interface CurrentOccupancy {
  asOf: string;
  totalMembers: number;
  totalGuests: number;
  items: {
    accessId: string;
    subjectType: SubjectType;
    displayName: string;
    entryAt: string;
    host: {
      id: string;
      displayName: string;
      groupId: string;
    };
  }[];
}

interface User {
  id: string;
  documentNumber: string;
  firstName: string;
  lastName: string;
  email: string;
  globalRole: string;
  primaryGroupId: string;
  active: boolean;
  createdAt: string;
}

export function AccessPage() {
  const { session } = useWorkspaceSession();
  const [currentOccupancy, setCurrentOccupancy] = useState<CurrentOccupancy | null>(null);
  const [accessEvents, setAccessEvents] = useState<AccessEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [scanLoading, setScanLoading] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [qrToken, setQrToken] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [manualLoading, setManualLoading] = useState(false);
  const [showManualDialog, setShowManualDialog] = useState(false);
  const [manualForm, setManualForm] = useState({
    subjectType: "MEMBER" as SubjectType,
    memberId: "",
    invitationId: "",
    direction: "ENTRY" as AccessDirection,
    checkpointId: "THIRD_FLOOR_RECEPTION",
    reason: "",
  });
  const [users, setUsers] = useState<User[]>([]);
  const [activeInvitations, setActiveInvitations] = useState<Array<{ id: string; guestName: string }>>([]);
  const isReceptionOrAdmin = session.user.globalRole === "RECEPTIONIST" || session.user.globalRole === "GLOBAL_ADMIN";

  const fetchOccupancy = useCallback(async () => {
    try {
      const res = await apiClient.get("/access-events/current");
      setCurrentOccupancy(res);
    } catch {
      toast.error("No se pudo cargar la ocupación");
    }
  }, []);

  const fetchAccessEvents = useCallback(async () => {
    try {
      const res = await apiClient.get("/access-events", {
        query: { page, pageSize: 20 },
      });
      setAccessEvents(res.items);
      setTotalPages(res.totalPages);
      setTotalItems(res.totalItems);
    } catch {
      toast.error("No se pudo cargar el historial");
    } finally {
      setLoading(false);
    }
  }, [page]);

  const fetchUsers = useCallback(async () => {
    try {
      const res = await apiClient.get("/users", {
        query: { active: true, pageSize: 100 },
      });
      setUsers(res.items);
    } catch {
      toast.error("No se pudieron cargar los datos auxiliares");
    }
  }, []);

  const fetchActiveInvitations = useCallback(async () => {
    try {
      const res = await apiClient.get("/invitations", {
        query: { status: "SCHEDULED", pageSize: 100 },
      });
      setActiveInvitations(
        res.items.map((inv: components["schemas"]["Invitation"]) => ({
          id: inv.id,
          guestName: `${inv.guest.firstName} ${inv.guest.lastName}`,
        })),
      );
    } catch {
      toast.error("No se pudieron cargar los datos auxiliares");
    }
  }, []);

  useEffect(() => {
    if (!isReceptionOrAdmin) {
      return;
    }

    async function load(): Promise<void> {
      await Promise.all([
        fetchOccupancy(),
        fetchAccessEvents(),
        fetchUsers(),
        fetchActiveInvitations(),
      ]);
    }
    void load();
  }, [fetchAccessEvents, fetchActiveInvitations, fetchOccupancy, fetchUsers, isReceptionOrAdmin]);

  const handleScan = async (qrToken: string, direction: AccessDirection) => {
    if (!qrToken.trim()) {
      toast.error("Escanea o ingresa un código QR");
      return;
    }
    setScanLoading(true);
    try {
      await apiClient.post("/access-events/scan", {
        body: { qrToken: qrToken.trim(), direction, checkpointId: "THIRD_FLOOR_RECEPTION" },
        idempotencyOperation: `scan-${direction}-${qrToken.trim()}`,
      });
      toast.success(`${direction === "ENTRY" ? "Entrada" : "Salida"} registrada`);
      fetchOccupancy();
      fetchAccessEvents();
    } catch {
      toast.error("No se pudo registrar el acceso");
    } finally {
      setScanLoading(false);
    }
  };

  const stopCamera = useCallback(() => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOpen(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    const detector = (window as Window & { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
    if (!detector) {
      setCameraError("Este navegador no permite detectar códigos QR directamente. Usa Chrome o Edge, o ingresa el token manualmente.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("El dispositivo no permite acceder a la cámara desde este contexto. Usa HTTPS o localhost.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      cameraStreamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setCameraError("No se pudo abrir la cámara. Revisa el permiso del navegador o usa el ingreso manual del token.");
    }
  }, []);

  useEffect(() => {
    if (!cameraOpen || !videoRef.current) return;
    const detector = new ((window as unknown as { BarcodeDetector: BarcodeDetectorConstructor }).BarcodeDetector)({ formats: ["qr_code"] });
    let animationFrame = 0;
    let active = true;
    const detect = async (): Promise<void> => {
      if (!active || !videoRef.current) return;
      try {
        const codes = await detector.detect(videoRef.current);
        const token = codes[0]?.rawValue?.trim();
        if (token) {
          setQrToken(token);
          stopCamera();
          toast.success("QR detectado. Elige entrada o salida para registrarlo.");
          return;
        }
      } catch {
        setCameraError("No se pudo leer ese código QR. Asegúrate de que esté enfocado y vuelve a intentarlo.");
      }
      animationFrame = requestAnimationFrame(() => void detect());
    };
    void detect();
    return () => {
      active = false;
      cancelAnimationFrame(animationFrame);
    };
  }, [cameraOpen, stopCamera]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualLoading(true);
    try {
      const body: components["schemas"]["ManualAccessRequest"] = {
        subjectType: manualForm.subjectType,
        direction: manualForm.direction,
        checkpointId: manualForm.checkpointId,
        reason: manualForm.reason,
        ...(manualForm.subjectType === "MEMBER"
          ? { memberId: manualForm.memberId }
          : { invitationId: manualForm.invitationId }),
      };

      await apiClient.post("/access-events/manual", {
        body,
        idempotencyOperation: `manual-${manualForm.direction}-${manualForm.subjectType}-${Date.now()}`,
      });
      toast.success("Acceso manual registrado");
      setShowManualDialog(false);
      setManualForm({
        subjectType: "MEMBER",
        memberId: "",
        invitationId: "",
        direction: "ENTRY",
        checkpointId: "THIRD_FLOOR_RECEPTION",
        reason: "",
      });
      fetchOccupancy();
      fetchAccessEvents();
    } catch {
      toast.error("No se pudo registrar el acceso manual");
    } finally {
      setManualLoading(false);
    }
  };

  const formatDateTime = (iso: string) => {
    return new Date(iso).toLocaleString("es-CO", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
  };

  const getDirectionBadge = (direction: AccessDirection) => (
    <StatusBadge
      tone={direction === "ENTRY" ? "success" : "warning"}
      label={direction === "ENTRY" ? "Entrada" : "Salida"}
    />
  );

  if (!isReceptionOrAdmin) {
    return (
      <div className="cud-access-page min-h-[calc(100vh-4rem)] bg-cud-bg text-cud-text flex items-center justify-center">
        <Card className="text-center p-8 max-w-md">
          <svg className="mx-auto h-16 w-16 text-cud-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          <h3 className="mt-4 text-lg font-medium text-cud-text">Acceso restringido</h3>
          <p className="mt-2 text-sm text-cud-text-muted">
            Esta sección es solo para personal de recepción y administradores globales.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="cud-access-page min-h-[calc(100vh-4rem)] bg-cud-bg text-cud-text">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-semibold text-cud-text">Control de acceso</h1>
            <p className="text-sm text-cud-text-muted">Escaneo QR, registro manual y ocupación actual</p>
          </div>
          <Button variant="secondary" onClick={() => { fetchOccupancy(); fetchAccessEvents(); }}>
            Actualizar
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <section className="lg:col-span-2 space-y-6">
            <Card>
              <div className="p-4 border-b border-cud-border">
                <h2 className="text-lg font-medium text-cud-text">Escaneo QR</h2>
                <p className="text-sm text-cud-text-muted">Escanea el código QR del miembro o invitado</p>
              </div>
              <div className="p-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Input
                      label="Token QR"
                      placeholder="Pega o escanea el token QR"
                      value={qrToken}
                      onChange={(event) => setQrToken(event.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleScan(qrToken, "ENTRY");
                        }
                      }}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      className="flex-1"
                      onClick={() => void handleScan(qrToken, "ENTRY")}
                      disabled={scanLoading}
                    >
                      {scanLoading ? "Registrando..." : "Registrar entrada"}
                    </Button>
                    <Button
                      variant="secondary"
                      className="flex-1"
                      onClick={() => void handleScan(qrToken, "EXIT")}
                      disabled={scanLoading}
                    >
                      {scanLoading ? "Registrando..." : "Registrar salida"}
                    </Button>
                  </div>
                </div>
                <div className="space-y-3">
                  {cameraOpen ? (
                    <div className="overflow-hidden rounded-lg border border-cud-border bg-black">
                      <video ref={videoRef} className="aspect-video w-full object-cover" muted playsInline aria-label="Vista previa de la cámara para escanear un código QR" />
                      <Button variant="secondary" className="m-3" onClick={stopCamera}>Cerrar cámara</Button>
                    </div>
                  ) : (
                    <Button variant="secondary" className="w-full sm:w-auto" onClick={() => void startCamera()}>Abrir cámara para escanear</Button>
                  )}
                  {cameraError ? <p role="alert" className="text-sm text-cud-danger">{cameraError}</p> : null}
                </div>
                <p className="text-xs text-cud-text-muted">
                  El token QR es de un solo uso y expira a los 60 segundos. Genera uno nuevo desde el carnet o el pase de invitado.
                </p>
              </div>
            </Card>

            <Card>
              <div className="p-4 border-b border-cud-border flex items-center justify-between">
                <h2 className="text-lg font-medium text-cud-text">Ocupación actual</h2>
                <span className="text-sm text-cud-text-muted">
                  Actualizado: {currentOccupancy ? formatDateTime(currentOccupancy.asOf) : "—"}
                </span>
              </div>
              <div className="p-4">
                <div className="grid gap-4 sm:grid-cols-3 mb-6">
                  <div className="rounded-lg bg-cud-surface-muted p-4 text-center">
                    <p className="text-3xl font-bold text-cud-primary">{currentOccupancy?.totalMembers ?? 0}</p>
                    <p className="text-sm text-cud-text-muted">Miembros dentro</p>
                  </div>
                  <div className="rounded-lg bg-cud-surface-muted p-4 text-center">
                    <p className="text-3xl font-bold text-cud-warning">{currentOccupancy?.totalGuests ?? 0}</p>
                    <p className="text-sm text-cud-text-muted">Invitados dentro</p>
                  </div>
                  <div className="rounded-lg bg-cud-surface-muted p-4 text-center">
                    <p className="text-3xl font-bold text-cud-text">{(currentOccupancy?.totalMembers ?? 0) + (currentOccupancy?.totalGuests ?? 0)}</p>
                    <p className="text-sm text-cud-text-muted">Total ocupantes</p>
                  </div>
                </div>

                {currentOccupancy && currentOccupancy.items.length > 0 ? (
                  <div className="space-y-2">
                    <h3 className="font-medium text-cud-text">Personas dentro</h3>
                    {currentOccupancy.items.map((item) => (
                      <div
                        key={item.accessId}
                        className="flex items-center justify-between p-3 rounded-lg bg-cud-surface-muted"
                      >
                        <div className="flex items-center gap-3">
                          <span className="rounded-full bg-cud-primary/10 p-2 text-cud-primary">
                            {item.subjectType === "MEMBER" ? (
                              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                              </svg>
                            ) : (
                              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                              </svg>
                            )}
                          </span>
                          <div>
                            <p className="font-medium text-cud-text">{item.displayName}</p>
                            <p className="text-xs text-cud-text-muted">
                              Entrada: {formatDateTime(item.entryAt)}
                              {item.host && ` · Anfitrión: ${item.host.displayName}`}
                            </p>
                          </div>
                        </div>
                        <StatusBadge
                          tone={item.subjectType === "MEMBER" ? "success" : "warning"}
                          label={item.subjectType === "MEMBER" ? "Miembro" : "Invitado"}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-center text-cud-text-muted py-8">No hay personas dentro en este momento</p>
                )}
              </div>
            </Card>
          </section>

          <section className="space-y-6">
            <Card>
              <div className="p-4 border-b border-cud-border flex items-center justify-between">
                <h2 className="text-lg font-medium text-cud-text">Registro manual</h2>
                <Button variant="secondary" size="sm" onClick={() => setShowManualDialog(true)}>
                  Nuevo registro
                </Button>
              </div>
              <div className="p-4">
                <p className="text-sm text-cud-text-muted mb-4">
                  Usa este formulario cuando el QR no funcione o el visitante no tenga dispositivo.
                </p>
                <div className="space-y-3">
                  <Input
                    label="Tipo de persona"
                    as="select"
                    value={manualForm.subjectType}
                    onChange={(e) => setManualForm((prev) => ({ ...prev, subjectType: e.target.value as SubjectType }))}
                  >
                    <option value="MEMBER">Miembro</option>
                    <option value="GUEST">Invitado</option>
                  </Input>
                  {manualForm.subjectType === "MEMBER" ? (
                    <Input
                      label="Miembro"
                      as="select"
                      value={manualForm.memberId}
                      onChange={(e) => setManualForm((prev) => ({ ...prev, memberId: e.target.value }))}
                      required
                    >
                      <option value="">Selecciona un miembro</option>
                      {users.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.firstName} {user.lastName} ({user.documentNumber})
                        </option>
                      ))}
                    </Input>
                  ) : (
                    <Input
                      label="Invitación"
                      as="select"
                      value={manualForm.invitationId}
                      onChange={(e) => setManualForm((prev) => ({ ...prev, invitationId: e.target.value }))}
                      required
                    >
                      <option value="">Selecciona una invitación activa</option>
                      {activeInvitations.map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          {inv.guestName} ({inv.id})
                        </option>
                      ))}
                    </Input>
                  )}
                  <Input
                    label="Dirección"
                    as="select"
                    value={manualForm.direction}
                    onChange={(e) => setManualForm((prev) => ({ ...prev, direction: e.target.value as AccessDirection }))}
                  >
                    <option value="ENTRY">Entrada</option>
                    <option value="EXIT">Salida</option>
                  </Input>
                  <Input
                    label="Punto de control"
                    value={manualForm.checkpointId}
                    onChange={(e) => setManualForm((prev) => ({ ...prev, checkpointId: e.target.value }))}
                    required
                  />
                  <Input
                    label="Motivo (obligatorio)"
                    value={manualForm.reason}
                    onChange={(e) => setManualForm((prev) => ({ ...prev, reason: e.target.value }))}
                    required
                    as="textarea"
                    rows={3}
                  />
                </div>
              </div>
            </Card>
          </section>
        </div>

        <section className="mt-6">
          <Card>
            <div className="p-4 border-b border-cud-border">
              <h2 className="text-lg font-medium text-cud-text">Historial de accesos</h2>
            </div>
            <div className="p-4">
              {loading ? (
                <div className="space-y-3">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="h-16 animate-pulse bg-cud-surface-muted rounded" />
                  ))}
                </div>
              ) : accessEvents.length === 0 ? (
                <p className="text-center text-cud-text-muted py-8">No hay registros de acceso</p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-cud-text-muted border-b border-cud-border">
                          <th className="pb-2 pr-4">Persona</th>
                          <th className="pb-2 pr-4">Tipo</th>
                          <th className="pb-2 pr-4">Dirección</th>
                          <th className="pb-2 pr-4">Momento</th>
                          <th className="pb-2">Anfitrión</th>
                        </tr>
                      </thead>
                      <tbody>
                        {accessEvents.map((event) => (
                          <tr key={event.accessId} className="border-b border-cud-border/50">
                            <td className="py-3 pr-4 font-medium text-cud-text">{event.displayName}</td>
                            <td className="py-3 pr-4">
                              <StatusBadge
                                tone={event.subjectType === "MEMBER" ? "success" : "warning"}
                                label={event.subjectType === "MEMBER" ? "Miembro" : "Invitado"}
                              />
                            </td>
                            <td className="py-3 pr-4">{getDirectionBadge(event.direction)}</td>
                            <td className="py-3 pr-4 text-cud-text-muted">{formatDateTime(event.occurredAt)}</td>
                            <td className="py-3 text-cud-text-muted">
                              {event.host ? event.host.displayName : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {totalPages > 1 && (
                    <nav className="mt-4 flex items-center justify-center gap-2" aria-label="Paginación">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page === 1}
                      >
                        Anterior
                      </Button>
                      <span className="text-sm text-cud-text-muted">
                        Página {page} de {totalPages} ({totalItems} total)
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={page === totalPages}
                      >
                        Siguiente
                      </Button>
                    </nav>
                  )}
                </>
              )}
            </div>
          </Card>
        </section>
      </div>

      <ManualAccessDialog
        open={showManualDialog}
        onClose={() => setShowManualDialog(false)}
        onSubmit={handleManualSubmit}
        form={manualForm}
        setForm={setManualForm}
        users={users}
        activeInvitations={activeInvitations}
        loading={manualLoading}
      />
    </div>
  );
}

interface ManualAccessDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  form: {
    subjectType: SubjectType;
    memberId: string;
    invitationId: string;
    direction: AccessDirection;
    checkpointId: string;
    reason: string;
  };
  setForm: React.Dispatch<React.SetStateAction<ManualAccessDialogProps["form"]>>;
  users: User[];
  activeInvitations: Array<{ id: string; guestName: string }>;
  loading: boolean;
}

function ManualAccessDialog({
  open,
  onClose,
  onSubmit,
  form,
  setForm,
  users,
  activeInvitations,
  loading,
}: ManualAccessDialogProps) {
  if (!open) return null;

  return (
    <MorphingDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title="Registro manual de acceso"
      description="Registra una entrada o salida cuando el QR no esté disponible."
    >
        <form onSubmit={onSubmit} className="mt-4 space-y-4">
          <Input
            label="Tipo de persona"
            as="select"
            value={form.subjectType}
            onChange={(e) => setForm((prev) => ({ ...prev, subjectType: e.target.value as SubjectType }))}
          >
            <option value="MEMBER">Miembro</option>
            <option value="GUEST">Invitado</option>
          </Input>

          {form.subjectType === "MEMBER" ? (
            <Input
              label="Miembro"
              as="select"
              value={form.memberId}
              onChange={(e) => setForm((prev) => ({ ...prev, memberId: e.target.value }))}
              required
            >
              <option value="">Selecciona un miembro</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.firstName} {user.lastName} ({user.documentNumber})
                </option>
              ))}
            </Input>
          ) : (
            <Input
              label="Invitación"
              as="select"
              value={form.invitationId}
              onChange={(e) => setForm((prev) => ({ ...prev, invitationId: e.target.value }))}
              required
            >
              <option value="">Selecciona una invitación activa</option>
              {activeInvitations.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.guestName} ({inv.id})
                </option>
              ))}
            </Input>
          )}

          <Input
            label="Dirección"
            as="select"
            value={form.direction}
            onChange={(e) => setForm((prev) => ({ ...prev, direction: e.target.value as AccessDirection }))}
          >
            <option value="ENTRY">Entrada</option>
            <option value="EXIT">Salida</option>
          </Input>

          <Input
            label="Punto de control"
            value={form.checkpointId}
            onChange={(e) => setForm((prev) => ({ ...prev, checkpointId: e.target.value }))}
            required
          />

          <Input
            label="Motivo (obligatorio)"
            value={form.reason}
            onChange={(e) => setForm((prev) => ({ ...prev, reason: e.target.value }))}
            required
            as="textarea"
            rows={3}
          />

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Registrando..." : "Registrar acceso"}
            </Button>
          </div>
        </form>
    </MorphingDialog>
  );
}
