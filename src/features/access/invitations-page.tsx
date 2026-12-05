"use client";

import { useState, useEffect, useCallback } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card } from "@/components/ui/card";
import { MorphingDialog } from "@/features/workspace/morphing-dialog";
import { apiClient } from "@/lib/api/client";
import { toAuthErrorView } from "@/features/auth/errors";
import { toast } from "sonner";

type InvitationStatus = "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "EXPIRED" | "CANCELLED";

interface Guest {
  documentNumber: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
}

interface Invitation {
  id: string;
  hostId: string;
  guest: Guest;
  spaceId: string;
  purpose: string;
  status: InvitationStatus;
  createdAt: string;
  validUntil: string;
  entryAt: string | null;
  exitAt: string | null;
}

interface Space {
  id: string;
  name: string;
  type: string;
  capacity: number;
  usageMode: string;
  operationalStatus: string;
  locationId: string;
}

const STATUS_LABELS: Record<InvitationStatus, string> = {
  SCHEDULED: "Programada",
  IN_PROGRESS: "En curso",
  COMPLETED: "Finalizada",
  EXPIRED: "Expirada",
  CANCELLED: "Cancelada",
};

const STATUS_TONES: Record<InvitationStatus, "success" | "warning" | "danger" | "info"> = {
  SCHEDULED: "info",
  IN_PROGRESS: "success",
  COMPLETED: "info",
  EXPIRED: "warning",
  CANCELLED: "danger",
};

export function InvitationsPage() {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showGuestPassDialog, setShowGuestPassDialog] = useState(false);
  const [guestPassToken, setGuestPassToken] = useState("");
  const [guestPassLink, setGuestPassLink] = useState("");

  const [formData, setFormData] = useState({
    guest: {
      documentNumber: "",
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
    },
    spaceId: "",
    purpose: "",
    validForMinutes: 120,
  });

  const fetchInvitations = useCallback(async () => {
    try {
      const res = await apiClient.get("/invitations", {
        query: { hostId: "me", page, pageSize: 10 },
      });
      setInvitations(res.items);
      setTotalPages(res.totalPages);
      setTotalItems(res.totalItems);
    } catch {
      toast.error("No se pudieron cargar las invitaciones");
    } finally {
      setLoading(false);
    }
  }, [page]);

  const fetchSpaces = useCallback(async () => {
    try {
      const res = await apiClient.get("/spaces", {
        query: { operationalStatus: "OPERATIONAL" },
      });
      setSpaces(res.items);
    } catch {
      toast.error("No se pudieron cargar los espacios");
    }
  }, []);

  useEffect(() => {
    async function load(): Promise<void> {
      setLoading(true);
      await fetchInvitations();
    }
    void load();
  }, [fetchInvitations]);

  useEffect(() => {
    async function load(): Promise<void> {
      await fetchSpaces();
    }
    void load();
  }, [fetchSpaces]);

  const finishCreate = (res: { guestPassToken: string; guestPassPath: string }) => {
    toast.success("Invitación creada");
    setShowCreateDialog(false);
    setFormData({
      guest: { documentNumber: "", firstName: "", lastName: "", email: "", phone: "" },
      spaceId: "",
      purpose: "",
      validForMinutes: 120,
    });
    setGuestPassToken(res.guestPassToken);
    const baseUrl = typeof window !== "undefined" ? window.location.origin : "";
    setGuestPassLink(`${baseUrl}${res.guestPassPath}#${res.guestPassToken}`);
    setShowGuestPassDialog(true);
    fetchInvitations();
  };

  const postInvitation = () =>
    apiClient.post("/invitations", {
      body: formData,
      idempotencyOperation: `createInvitation:${Date.now()}`,
    });

  const handleCreateInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await postInvitation();
      finishCreate(res);
    } catch (caught) {
      const err = toAuthErrorView(caught);
      if (err.code === "OPEN_INVITATION_EXISTS") {
        const open = invitations.filter((invitation) => invitation.status === "IN_PROGRESS" || invitation.status === "SCHEDULED");
        const label = open.map((invitation) => `${invitation.guest.firstName} ${invitation.guest.lastName}`).join(", ");
        if (!confirm(`Ya tenés invitaciones abiertas (${label || "la actual"}). ¿Cancelarlas y crear la nueva?`)) {
          setCreating(false);
          return;
        }
        try {
          for (const invitation of open) {
            await apiClient.post("/invitations/{invitationId}/cancel", {
              params: { invitationId: invitation.id },
              body: { reason: "Reemplazada por una nueva invitación" },
            });
          }
          const res = await postInvitation();
          finishCreate(res);
        } catch (retryCaught) {
          toast.error(toAuthErrorView(retryCaught).description);
        }
      } else {
        toast.error(err.description);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleCancel = async (invitation: Invitation) => {
    if (!confirm(`¿Cancelar la invitación de ${invitation.guest.firstName} ${invitation.guest.lastName}?`)) return;
    try {
      await apiClient.post("/invitations/{invitationId}/cancel", {
        params: { invitationId: invitation.id },
        idempotencyOperation: `cancelInvitation-${invitation.id}`,
      });
      toast.success("Invitación cancelada");
      fetchInvitations();
    } catch {
      toast.error("No se pudo cancelar la invitación");
    }
  };

  const handleRenew = async (invitation: Invitation) => {
    const minutes = prompt("Minutos de vigencia adicional (15-120):", "60");
    if (!minutes) return;
    const validForMinutes = parseInt(minutes, 10);
    if (isNaN(validForMinutes) || validForMinutes < 15 || validForMinutes > 120) {
      toast.error("Valor inválido");
      return;
    }
    try {
      await apiClient.post("/invitations/{invitationId}/renew", {
        params: { invitationId: invitation.id },
        body: { validForMinutes },
        idempotencyOperation: `renewInvitation-${invitation.id}`,
      });
      toast.success("Invitación renovada");
      fetchInvitations();
    } catch {
      toast.error("No se pudo renovar la invitación");
    }
  };

  const handleRotatePass = async (invitation: Invitation) => {
    if (!confirm("¿Generar un nuevo pase? El anterior quedará invalidado.")) return;
    try {
      const res = await apiClient.post("/invitations/{invitationId}/rotate-pass", {
        params: { invitationId: invitation.id },
        idempotencyOperation: `rotatePass-${invitation.id}`,
      });
      toast.success("Pase rotado");
      setGuestPassToken(res.guestPassToken);
      const baseUrl = typeof window !== "undefined" ? window.location.origin : "";
      setGuestPassLink(`${baseUrl}${res.guestPassPath}#${res.guestPassToken}`);
      setShowGuestPassDialog(true);
    } catch {
      toast.error("No se pudo rotar el pase");
    }
  };

  const canCancel = (status: InvitationStatus) => status === "SCHEDULED";
  const canRenew = (status: InvitationStatus) => status === "SCHEDULED";
  const canRotate = (status: InvitationStatus) => status === "SCHEDULED" || status === "IN_PROGRESS";

  return (
    <div className="cud-invitations-page min-h-[calc(100vh-4rem)] bg-cud-bg text-cud-text">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-semibold text-cud-text">Invitaciones</h1>
            <p className="text-sm text-cud-text-muted">Gestiona tus visitantes y pases de acceso</p>
          </div>
          <Button onClick={() => setShowCreateDialog(true)} disabled={creating}>
            Nueva invitación
          </Button>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <Card key={i} className="animate-pulse">
                <div className="h-32 bg-cud-surface-muted rounded" />
              </Card>
            ))}
          </div>
        ) : invitations.length === 0 ? (
          <Card className="text-center py-12">
            <svg className="mx-auto h-12 w-12 text-cud-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
            </svg>
            <h3 className="mt-4 text-lg font-medium text-cud-text">Sin invitaciones</h3>
            <p className="mt-2 text-sm text-cud-text-muted">Crea tu primera invitación para un visitante</p>
            <Button variant="secondary" className="mt-4" onClick={() => setShowCreateDialog(true)}>
              Nueva invitación
            </Button>
          </Card>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {invitations.map((invitation) => (
                <InvitationCard
                  key={invitation.id}
                  invitation={invitation}
                  onCancel={handleCancel}
                  onRenew={handleRenew}
                  onRotatePass={handleRotatePass}
                  canCancel={canCancel(invitation.status)}
                  canRenew={canRenew(invitation.status)}
                  canRotate={canRotate(invitation.status)}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <nav className="mt-6 flex items-center justify-center gap-2" aria-label="Paginación">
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

      <CreateInvitationDialog
        open={showCreateDialog}
        onClose={() => setShowCreateDialog(false)}
        onSubmit={handleCreateInvitation}
        spaces={spaces}
        formData={formData}
        setFormData={setFormData}
        creating={creating}
      />

      <GuestPassDialog
        open={showGuestPassDialog}
        onClose={() => setShowGuestPassDialog(false)}
        guestPassToken={guestPassToken}
        guestPassLink={guestPassLink}
      />
    </div>
  );
}

interface InvitationCardProps {
  invitation: Invitation;
  onCancel: (inv: Invitation) => void;
  onRenew: (inv: Invitation) => void;
  onRotatePass: (inv: Invitation) => void;
  canCancel: boolean;
  canRenew: boolean;
  canRotate: boolean;
}

function InvitationCard({
  invitation,
  onCancel,
  onRenew,
  onRotatePass,
  canCancel,
  canRenew,
  canRotate,
}: InvitationCardProps) {
  const statusTone = STATUS_TONES[invitation.status] ?? "info";
  const validUntilDate = new Date(invitation.validUntil);
  const isExpired = validUntilDate < new Date() && invitation.status === "SCHEDULED";

  return (
    <Card className="cud-invitation-card flex flex-col">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-cud-text truncate">
            {invitation.guest.firstName} {invitation.guest.lastName}
          </h3>
          <p className="text-sm text-cud-text-muted">{invitation.purpose}</p>
        </div>
        <StatusBadge tone={statusTone} label={STATUS_LABELS[invitation.status]} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-cud-text-muted">
        <span className="flex items-center gap-1">
          <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          {invitation.spaceId}
        </span>
        <span className="flex items-center gap-1">
          <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          {validUntilDate.toLocaleString("es-CO", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {canCancel && (
          <Button
            variant="outline"
            size="sm"
            className="flex-1 sm:flex-none text-cud-error border-cud-error hover:bg-cud-error/10"
            onClick={() => onCancel(invitation)}
          >
            Cancelar
          </Button>
        )}
        {canRenew && (
          <Button
            variant="secondary"
            size="sm"
            className="flex-1 sm:flex-none"
            onClick={() => onRenew(invitation)}
          >
            Renovar
          </Button>
        )}
        {canRotate && (
          <Button
            variant="secondary"
            size="sm"
            className="flex-1 sm:flex-none"
            onClick={() => onRotatePass(invitation)}
          >
            Rotar pase
          </Button>
        )}
      </div>

      {isExpired && invitation.status === "SCHEDULED" && (
        <div className="mt-3 p-2 rounded bg-cud-warning/10 border border-cud-warning/30 text-xs text-cud-warning">
          Esta invitación ha expirado
        </div>
      )}
    </Card>
  );
}

interface CreateInvitationDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  spaces: Space[];
  formData: {
    guest: Guest;
    spaceId: string;
    purpose: string;
    validForMinutes: number;
  };
  setFormData: React.Dispatch<React.SetStateAction<CreateInvitationDialogProps["formData"]>>;
  creating: boolean;
}

function CreateInvitationDialog({ open, onClose, onSubmit, spaces, formData, setFormData, creating }: CreateInvitationDialogProps) {
  if (!open) return null;

  const handleChange = (field: string, value: string | number) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleGuestChange = (field: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      guest: { ...prev.guest, [field]: value },
    }));
  };

  return (
    <MorphingDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title="Nueva invitación"
      description="Los datos del invitado son obligatorios."
    >
        <form onSubmit={onSubmit} className="mt-4 space-y-4">
          <div className="space-y-3">
            <h3 className="font-medium text-cud-text">Datos del invitado</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Nombres"
                value={formData.guest.firstName}
                onChange={(e) => handleGuestChange("firstName", e.target.value)}
                required
              />
              <Input
                label="Apellidos"
                value={formData.guest.lastName}
                onChange={(e) => handleGuestChange("lastName", e.target.value)}
                required
              />
              <Input
                label="Documento"
                value={formData.guest.documentNumber}
                onChange={(e) => handleGuestChange("documentNumber", e.target.value)}
                required
              />
              <Input
                label="Correo"
                type="email"
                value={formData.guest.email}
                onChange={(e) => handleGuestChange("email", e.target.value)}
                required
              />
              <Input
                label="Teléfono"
                value={formData.guest.phone}
                onChange={(e) => handleGuestChange("phone", e.target.value)}
                required
                className="sm:col-span-2"
              />
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="font-medium text-cud-text">Detalles de la visita</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Espacio"
                as="select"
                value={formData.spaceId}
                onChange={(e) => handleChange("spaceId", e.target.value)}
                required
              >
                <option value="">Selecciona un espacio</option>
                {spaces.map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.name}
                  </option>
                ))}
              </Input>
              <Input
                label="Motivo"
                value={formData.purpose}
                onChange={(e) => handleChange("purpose", e.target.value)}
                required
                className="sm:col-span-2"
              />
              <Input
                label="Vigencia (minutos)"
                type="number"
                min="15"
                max="120"
                value={formData.validForMinutes}
                onChange={(e) => handleChange("validForMinutes", parseInt(e.target.value, 10) || 120)}
                required
              />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? "Creando..." : "Crear invitación"}
            </Button>
          </div>
        </form>
    </MorphingDialog>
  );
}

interface GuestPassDialogProps {
  open: boolean;
  onClose: () => void;
  guestPassToken: string;
  guestPassLink: string;
}

function GuestPassDialog({ open, onClose, guestPassToken, guestPassLink }: GuestPassDialogProps) {
  if (!open) return null;

  const copyLink = async () => {
    await navigator.clipboard.writeText(guestPassLink);
  };

  return (
    <MorphingDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title="Pase de invitado creado"
      description="Comparte este enlace de forma segura con tu invitado."
    >
        <div className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-cud-text-muted mb-1">Enlace seguro (fragmento)</label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={guestPassLink}
                className="flex-1 rounded-md bg-cud-surface-muted border border-cud-border px-3 py-2 text-sm font-mono text-cud-text"
              />
              <Button variant="secondary" size="sm" onClick={copyLink}>
                Copiar
              </Button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-cud-text-muted mb-1">Token del pase</label>
            <input
              type="text"
              readOnly
              value={guestPassToken}
              className="w-full rounded-md bg-cud-surface-muted border border-cud-border px-3 py-2 text-sm font-mono text-cud-text"
            />
          </div>

          <QRCodeSVG
            value={guestPassLink}
            size={160}
            level="M"
            includeMargin
            bgColor="#FFFFFF"
            fgColor="#000000"
            className="mx-auto"
          />

          <p className="text-center text-xs text-cud-text-muted">
            El invitado usa este enlace con el token en el fragmento (#token).
            El token nunca se envía al servidor en logs ni query strings.
          </p>
        </div>

        <div className="mt-6 flex justify-end">
          <Button onClick={onClose}>Entendido</Button>
        </div>
    </MorphingDialog>
  );
}