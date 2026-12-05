"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
import { toAuthErrorView, type AuthErrorView } from "@/features/auth/errors";
import { apiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { WorkspaceMetricCard } from "./metric-card";
import { MorphingDialog } from "./morphing-dialog";
import { useWorkspaceSession } from "./workspace-session-provider";
import { getWorkspaceEnumLabel } from "./enum-label";
import { normalizeObjectHistory } from "./object-history";

type ObjectItem = components["schemas"]["Object"];
type Category = components["schemas"]["Category"];
type Space = components["schemas"]["Space"];
type HistoryEntry = components["schemas"]["ObjectHistoryEntry"];
type Tab = "objects" | "categories" | "spaces";
type DialogKind = "object" | "status" | "history" | "category" | "space";

interface AddressExtraView {
  tipoComplementoId: string;
  texto: string;
}

interface AddressView {
  id: string;
  ciudad: string;
  departamento: string;
  tipoLinea1Id: string;
  numero1?: string | null;
  complemento1Id?: string | null;
  numero2?: string | null;
  complemento2Id?: string | null;
  numero3?: string | null;
  complemento3Id?: string | null;
  extras?: { tipoComplementoId: string; texto: string }[];
}

type SpaceWithAddress = Space & { address?: AddressView | null };

function formatAddress(address: AddressView | null | undefined): string {
  if (!address) return "";
  const parts: string[] = [];
  if (address.tipoLinea1Id) parts.push(address.tipoLinea1Id);
  if (address.numero1) parts.push(address.numero1);
  if (address.complemento1Id) parts.push(address.complemento1Id);
  if (address.numero2) parts.push(address.numero2);
  if (address.complemento2Id) parts.push(address.complemento2Id);
  if (address.numero3) parts.push(address.numero3);
  if (address.complemento3Id) parts.push(address.complemento3Id);
  const extras = (address.extras ?? []).map((extra) => `${extra.tipoComplementoId} ${extra.texto}`).join(", ");
  const line = parts.join(" ");
  return extras ? `${line}, ${extras}` : line;
}

interface CatalogItem {
  id: string;
  codigo: string;
  descripcion?: string | null;
}

interface AddressCatalogs {
  tiposLinea1: CatalogItem[];
  complementos: CatalogItem[];
  tiposComplemento: CatalogItem[];
}

interface InventoryData {
  objects: ObjectItem[];
  categories: Category[];
  spaces: Space[];
}

interface DialogState {
  kind: DialogKind;
  item?: ObjectItem | Category | Space;
}

interface InventoryForm {
  name: string;
  description: string;
  serialNumber: string;
  categoryId: string;
  ownerGroupId: string;
  allowsExternalLoan: boolean;
  estimatedValue: string;
  observations: string;
  targetStatus: "AVAILABLE" | "MAINTENANCE" | "RETIRED";
  typeId: string;
  capacity: string;
  usageMode: "RESERVABLE" | "FREE_ACCESS";
  operationalStatus: "OPERATIONAL" | "MAINTENANCE" | "INACTIVE";
  ciudad: string;
  departamento: string;
  tipoLinea1Id: string;
  numero1: string;
  complemento1Id: string;
  numero2: string;
  complemento2Id: string;
  numero3: string;
  complemento3Id: string;
  extras: AddressExtraView[];
}

const EMPTY_FORM: InventoryForm = {
  name: "",
  description: "",
  serialNumber: "",
  categoryId: "",
  ownerGroupId: "",
  allowsExternalLoan: false,
  estimatedValue: "0.00",
  observations: "",
  targetStatus: "MAINTENANCE",
  typeId: "TE01",
  capacity: "4",
  usageMode: "RESERVABLE",
  operationalStatus: "OPERATIONAL",
  ciudad: "Bogotá",
  departamento: "Cundinamarca",
  tipoLinea1Id: "TL01",
  numero1: "",
  complemento1Id: "",
  numero2: "",
  complemento2Id: "",
  numero3: "",
  complemento3Id: "",
  extras: [],
};

export function InventoryPage() {
  const { session } = useWorkspaceSession();
  const isGlobalAdmin = session.user.globalRole === "GLOBAL_ADMIN";
  const adminGroupId = session.memberships.find((membership) => membership.groupRole === "GROUP_ADMIN" && membership.status === "ACTIVE")?.groupId;
  const canManage = isGlobalAdmin || Boolean(adminGroupId);
  const [data, setData] = useState<InventoryData | null>(null);
  const [error, setError] = useState<AuthErrorView | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<Tab>("objects");
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [form, setForm] = useState<InventoryForm>(EMPTY_FORM);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyError, setHistoryError] = useState<AuthErrorView | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [catalogs, setCatalogs] = useState<AddressCatalogs | null>(null);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load(): Promise<void> {
      setIsLoading(true);
      setError(null);
      try {
        const signal = controller.signal;
        const [objects, categories, spaces] = await Promise.all([
          apiClient.get("/objects", { query: { page: 1, pageSize: 100 }, signal }),
          apiClient.get("/categories", { query: { page: 1, pageSize: 100 }, signal }),
          apiClient.get("/spaces", { query: { page: 1, pageSize: 100 }, signal }),
        ]);
        if (active) setData({ objects: objects.items, categories: categories.items, spaces: spaces.items });
      } catch (caught) {
        if (active) setError(toAuthErrorView(caught));
      } finally {
        if (active) setIsLoading(false);
      }
      try {
        const catalogsRes = await apiClient.get("/address/catalogs", { signal: controller.signal });
        if (active) setCatalogs(catalogsRes as unknown as AddressCatalogs);
      } catch {
        if (active) setCatalogs(null);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt]);

  function field<K extends keyof InventoryForm>(key: K, value: InventoryForm[K]): void {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function setExtra(index: number, key: keyof AddressExtraView, value: string): void {
    setForm((current) => ({
      ...current,
      extras: current.extras.map((extra, i) => (i === index ? { ...extra, [key]: value } : extra)),
    }));
  }

  function addExtra(): void {
    setForm((current) => ({
      ...current,
      extras: [...current.extras, { tipoComplementoId: catalogs?.tiposComplemento[0]?.id ?? "TCL01", texto: "" }],
    }));
  }

  function removeExtra(index: number): void {
    setForm((current) => ({ ...current, extras: current.extras.filter((_, i) => i !== index) }));
  }

  function openDialog(kind: DialogKind, item?: ObjectItem | Category | Space): void {
    const next = { ...EMPTY_FORM, ownerGroupId: adminGroupId ?? "" };
    if (kind === "object" && item) {
      const object = item as ObjectItem;
      Object.assign(next, {
        name: object.name,
        serialNumber: object.serialNumber,
        categoryId: object.categoryId,
        ownerGroupId: object.ownerGroupId,
        allowsExternalLoan: object.allowsExternalLoan,
        estimatedValue: object.estimatedValue,
      });
    } else if (kind === "category" && item) {
      const category = item as Category;
      Object.assign(next, { name: category.name, description: category.description });
    } else if (kind === "space" && item) {
      const space = item as SpaceWithAddress;
      const address = space.address;
      Object.assign(next, {
        name: space.name,
        typeId: space.type === "MEETING_ROOM" ? "TE01" : "TE02",
        capacity: String(space.capacity),
        usageMode: space.usageMode,
        operationalStatus: space.operationalStatus,
        ciudad: address?.ciudad ?? next.ciudad,
        departamento: address?.departamento ?? next.departamento,
        tipoLinea1Id: address?.tipoLinea1Id ?? next.tipoLinea1Id,
        numero1: address?.numero1 ?? "",
        complemento1Id: address?.complemento1Id ?? "",
        numero2: address?.numero2 ?? "",
        complemento2Id: address?.complemento2Id ?? "",
        numero3: address?.numero3 ?? "",
        complemento3Id: address?.complemento3Id ?? "",
        extras: (address?.extras ?? []).map((extra) => ({ tipoComplementoId: extra.tipoComplementoId, texto: extra.texto })),
      });
    } else if (kind === "object" && data?.categories[0]) {
      next.categoryId = data.categories[0].id;
    }
    setForm(next);
    setDialog({ kind, item });
    if (kind === "history" && item) {
      const object = item as ObjectItem;
      setHistory([]);
      setHistoryError(null);
      void apiClient.get("/objects/{objectId}/history", { params: { objectId: object.id } })
        .then((response) => {
          const entries = normalizeObjectHistory(response);
          if (!entries) {
            setHistoryError({
              title: "Historial no disponible",
              description: "La respuesta del servicio no tiene el formato esperado.",
              code: "INVALID_RESPONSE",
            });
            return;
          }
          setHistory(entries);
        })
        .catch((caught) => setHistoryError(toAuthErrorView(caught)));
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!dialog) return;
    setIsSubmitting(true);
    try {
      if (dialog.kind === "object") {
        const body = {
          categoryId: form.categoryId,
          name: form.name,
          serialNumber: form.serialNumber,
          allowsExternalLoan: form.allowsExternalLoan,
          estimatedValue: form.estimatedValue,
          currency: "COP",
        };
        if (dialog.item) {
          await apiClient.patch("/objects/{objectId}", {
            params: { objectId: (dialog.item as ObjectItem).id },
            body,
          });
        } else {
          await apiClient.post("/groups/{groupId}/objects", {
            params: { groupId: form.ownerGroupId },
            body,
            idempotencyOperation: `create-object:${form.ownerGroupId}:${form.serialNumber}`,
          });
        }
      } else if (dialog.kind === "status") {
        await apiClient.post("/objects/{objectId}/status", {
          params: { objectId: (dialog.item as ObjectItem).id },
          body: { targetStatus: form.targetStatus, observations: form.observations },
        });
      } else if (dialog.kind === "category") {
        const body = { name: form.name, description: form.description };
        if (dialog.item) {
          await apiClient.patch("/categories/{categoryId}", {
            params: { categoryId: (dialog.item as Category).id },
            body,
          });
        } else {
          await apiClient.post("/categories", { body, idempotencyOperation: `create-category:${form.name}` });
        }
      } else if (dialog.kind === "space") {
        const address = {
          ciudad: form.ciudad,
          departamento: form.departamento,
          tipoLinea1Id: form.tipoLinea1Id,
          numero1: form.numero1 || null,
          complemento1Id: form.complemento1Id || null,
          numero2: form.numero2 || null,
          complemento2Id: form.complemento2Id || null,
          numero3: form.numero3 || null,
          complemento3Id: form.complemento3Id || null,
          extras: form.extras
            .filter((extra) => extra.texto.trim().length > 0)
            .map((extra) => ({ tipoComplementoId: extra.tipoComplementoId, texto: extra.texto.trim() })),
        };
        const body = {
          name: form.name,
          typeId: form.typeId,
          capacity: Number(form.capacity),
          usageMode: form.usageMode,
          operationalStatus: form.operationalStatus,
          address,
        };
        if (dialog.item) {
          await apiClient.patch("/spaces/{spaceId}", {
            params: { spaceId: (dialog.item as Space).id },
            body,
          });
        } else {
          await apiClient.post("/spaces", { body, idempotencyOperation: `create-space:${form.name}:${Date.now()}` });
        }
      }
      toast.success(dialog.item ? "Cambios guardados" : "Registro creado");
      setDialog(null);
      reload();
    } catch (caught) {
      toast.error(toAuthErrorView(caught).description);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) return <LoadingState title="Consultando inventario" />;
  if (error) return <ErrorState title={error.title} description={error.description} code={error.code} onRetry={reload} />;
  if (!data) return null;

  const normalized = query.trim().toLocaleLowerCase("es");
  const objects = data.objects.filter((object) => `${object.name} ${object.serialNumber} ${object.ownerGroupId}`.toLocaleLowerCase("es").includes(normalized));
  const available = data.objects.filter((object) => object.status === "AVAILABLE").length;

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">OPERACIÓN · INVENTARIO</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cud-text sm:text-4xl">Recursos y espacios</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-cud-text-muted sm:text-base">Inventario real con estados, categorías, espacios e historial conservado.</p>
        </div>
        {canManage ? (
          <Button onClick={() => openDialog(tab === "categories" ? "category" : tab === "spaces" ? "space" : "object")}>
            {tab === "categories" ? "Nueva categoría" : tab === "spaces" ? "Nuevo espacio" : "Añadir recurso"}
          </Button>
        ) : null}
      </div>

      <section aria-label="Indicadores de inventario" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <WorkspaceMetricCard label="Objetos" value={data.objects.length} />
        <WorkspaceMetricCard label="Disponibles" value={available} />
        <WorkspaceMetricCard label="Categorías" value={data.categories.length} />
        <WorkspaceMetricCard label="Espacios" value={data.spaces.length} />
      </section>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo de inventario">
        {(["objects", "categories", "spaces"] as Tab[]).map((item) => (
          <Button key={item} variant={tab === item ? "primary" : "secondary"} aria-pressed={tab === item} onClick={() => setTab(item)}>
            {item === "objects" ? "Objetos" : item === "categories" ? "Categorías" : "Espacios"}
          </Button>
        ))}
      </div>

      {tab === "objects" ? (
        <section className="cud-card min-w-0 p-4 sm:p-6">
          <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div><h2 className="text-base font-semibold text-cud-text">Objetos registrados</h2><p className="mt-1 text-xs text-cud-text-muted">Busca por nombre, serial o grupo propietario.</p></div>
            <div className="w-full sm:max-w-[280px]"><Input label="Buscar recursos" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          </header>
          {objects.length === 0 ? <EmptyState title="Sin objetos coincidentes" description="Ajusta la búsqueda o registra un nuevo recurso." /> : (
            <>
            <div className="space-y-3 md:hidden">
              {objects.map((object) => (
                <article key={object.id} className="rounded-md border border-cud-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-medium text-cud-text">{object.name}</h3>
                      <p className="mt-1 break-all font-mono text-xs text-cud-text-muted">{object.id} · {object.serialNumber}</p>
                    </div>
                    <StatusBadge tone={object.status === "AVAILABLE" ? "success" : object.status === "ON_LOAN" ? "warning" : "info"} label={getWorkspaceEnumLabel(object.status)} />
                  </div>
                  <p className="mt-3 font-mono text-xs text-cud-text-muted">Grupo propietario: {object.ownerGroupId}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button size="sm" variant="ghost" onClick={() => openDialog("history", object)}>Historial</Button>
                    {canManage && (isGlobalAdmin || object.ownerGroupId === adminGroupId) ? <Button size="sm" variant="secondary" onClick={() => openDialog("object", object)}>Editar</Button> : null}
                    {canManage && object.status !== "ON_LOAN" && (isGlobalAdmin || object.ownerGroupId === adminGroupId) ? <Button size="sm" variant="ghost" onClick={() => openDialog("status", object)}>Estado</Button> : null}
                  </div>
                </article>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead><tr className="border-b border-cud-border font-mono text-[10px] uppercase text-cud-text-muted"><th className="px-2 py-3">Recurso</th><th className="px-2 py-3">Grupo</th><th className="px-2 py-3">Estado</th><th className="px-2 py-3 text-right">Acciones</th></tr></thead>
                <tbody>{objects.map((object) => (
                  <tr key={object.id} className="border-b border-cud-border/70 last:border-0">
                    <th scope="row" className="px-2 py-4"><span className="block font-medium">{object.name}</span><span className="font-mono text-xs text-cud-text-muted">{object.id} · {object.serialNumber}</span></th>
                    <td className="px-2 py-4 font-mono text-xs">{object.ownerGroupId}</td>
                    <td className="px-2 py-4"><StatusBadge tone={object.status === "AVAILABLE" ? "success" : object.status === "ON_LOAN" ? "warning" : "info"} label={getWorkspaceEnumLabel(object.status)} /></td>
                    <td className="px-2 py-4"><div className="flex flex-wrap justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => openDialog("history", object)}>Historial</Button>
                      {canManage && (isGlobalAdmin || object.ownerGroupId === adminGroupId) ? <Button size="sm" variant="secondary" onClick={() => openDialog("object", object)}>Editar</Button> : null}
                      {canManage && object.status !== "ON_LOAN" && (isGlobalAdmin || object.ownerGroupId === adminGroupId) ? <Button size="sm" variant="ghost" onClick={() => openDialog("status", object)}>Estado</Button> : null}
                    </div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            </>
          )}
        </section>
      ) : null}

      {tab === "categories" ? (
        <section className="cud-card p-4 sm:p-6">
          <h2 className="mb-5 text-base font-semibold text-cud-text">Categorías de recursos</h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.categories.map((category) => (
              <li key={category.id} className="rounded-md border border-cud-border p-4">
                <p className="font-medium text-cud-text">{category.name}</p>
                <p className="mt-1 text-sm text-cud-text-muted">{category.description}</p>
                <p className="mt-2 font-mono text-xs text-cud-text-muted">{category.id}</p>
                {isGlobalAdmin ? <Button size="sm" variant="ghost" className="mt-3" onClick={() => openDialog("category", category)}>Editar</Button> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {tab === "spaces" ? (
        <section className="cud-card p-4 sm:p-6">
          <h2 className="mb-5 text-base font-semibold text-cud-text">Espacios operativos</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {data.spaces.map((space) => (
              <li key={space.id} className="rounded-md border border-cud-border p-4">
                <div className="flex items-start justify-between gap-3"><div><p className="font-medium text-cud-text">{space.name}</p><p className="mt-1 font-mono text-xs text-cud-text-muted">{space.id} · {getWorkspaceEnumLabel(space.type)} · {space.capacity} personas</p></div><StatusBadge tone={space.operationalStatus === "OPERATIONAL" ? "success" : "warning"} label={getWorkspaceEnumLabel(space.operationalStatus)} /></div>
                <p className="mt-2 text-sm text-cud-text-muted">{space.usageMode}</p>
                <p className="mt-1 font-mono text-xs text-cud-text-muted">{formatAddress((space as SpaceWithAddress).address)}</p>
                {isGlobalAdmin ? <Button size="sm" variant="ghost" className="mt-3" onClick={() => openDialog("space", space)}>Editar</Button> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <MorphingDialog
        open={dialog !== null}
        onOpenChange={(open) => { if (!open) setDialog(null); }}
        title={dialog?.kind === "history" ? "Historial del objeto" : dialog?.item ? "Editar registro" : "Crear registro"}
        description={dialog?.kind === "status" ? "Cambia el estado operativo y conserva las observaciones en el historial." : undefined}
      >
        {dialog?.kind === "history" ? (
          historyError ? (
            <ErrorState title={historyError.title} description={historyError.description} code={historyError.code} />
          ) : history.length === 0 ? <EmptyState title="Sin historial" description="Todavía no hay cambios registrados para este objeto." /> : (
            <ul className="space-y-3">{history.map((entry, index) => <li key={`${entry.changedAt}-${index}`} className="border-l-2 border-cud-accent pl-3"><p className="font-mono text-xs text-cud-text-muted">{new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", hourCycle: "h23" }).format(new Date(entry.changedAt))}</p><p className="mt-1 text-sm font-medium">{entry.status}</p><p className="text-sm text-cud-text-muted">{entry.observations}</p></li>)}</ul>
          )
        ) : dialog ? (
          <form className="space-y-4" onSubmit={submit}>
            {dialog.kind === "status" ? (
              <>
                <Input label="Estado destino" as="select" value={form.targetStatus} onChange={(event) => field("targetStatus", event.target.value as InventoryForm["targetStatus"])}>
                  <option value="AVAILABLE">Disponible</option>
                  <option value="MAINTENANCE">Mantenimiento</option>
                  <option value="RETIRED">Retirado</option>
                </Input>
                <Input label="Observaciones" as="textarea" rows={3} value={form.observations} onChange={(event) => field("observations", event.target.value)} required />
              </>
            ) : null}
            {dialog.kind === "object" || dialog.kind === "category" || dialog.kind === "space" ? (
              <Input label="Nombre" value={form.name} onChange={(event) => field("name", event.target.value)} required />
            ) : null}
            {dialog.kind === "category" ? (
              <Input label="Descripción" as="textarea" rows={3} value={form.description} onChange={(event) => field("description", event.target.value)} required />
            ) : null}
            {dialog.kind === "object" ? (
              <>
                <Input label="Serial" value={form.serialNumber} onChange={(event) => field("serialNumber", event.target.value)} required />
                <Input label="Categoría" as="select" value={form.categoryId} onChange={(event) => field("categoryId", event.target.value)} required>
                  {data.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </Input>
                {!dialog.item ? <Input label="Grupo propietario" value={form.ownerGroupId} onChange={(event) => field("ownerGroupId", event.target.value)} readOnly={!isGlobalAdmin} required /> : null}
                <Input label="Valor estimado COP" value={form.estimatedValue} onChange={(event) => field("estimatedValue", event.target.value)} helperText="Usa dos decimales, por ejemplo 1500000.00" required />
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.allowsExternalLoan} onChange={(event) => field("allowsExternalLoan", event.target.checked)} /> Permite préstamos a otros grupos</label>
              </>
            ) : null}
            {dialog.kind === "space" ? (
              <>
                <Input label="Tipo de espacio" as="select" value={form.typeId} onChange={(event) => field("typeId", event.target.value)}><option value="TE01">Sala de juntas</option><option value="TE02">Coworking</option></Input>
                <Input label="Capacidad" type="number" min={1} value={form.capacity} onChange={(event) => field("capacity", event.target.value)} required />
                <Input label="Modalidad" as="select" value={form.usageMode} onChange={(event) => field("usageMode", event.target.value as InventoryForm["usageMode"])}><option value="RESERVABLE">Reservable</option><option value="FREE_ACCESS">Uso libre</option></Input>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input label="Ciudad" value={form.ciudad} onChange={(event) => field("ciudad", event.target.value)} required />
                  <Input label="Departamento" value={form.departamento} onChange={(event) => field("departamento", event.target.value)} required />
                </div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">Dirección · línea principal</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input label="Tipo de vía" as="select" value={form.tipoLinea1Id} onChange={(event) => field("tipoLinea1Id", event.target.value)} required>
                    {(catalogs?.tiposLinea1 ?? [{ id: form.tipoLinea1Id, codigo: form.tipoLinea1Id }]).map((item) => (
                      <option key={item.id} value={item.id}>{item.descripcion ?? item.codigo}</option>
                    ))}
                  </Input>
                  <Input label="Número 1" value={form.numero1} onChange={(event) => field("numero1", event.target.value)} placeholder="77B" />
                  <Input label="Complemento 1" as="select" value={form.complemento1Id} onChange={(event) => field("complemento1Id", event.target.value)}>
                    <option value="">(sin complemento)</option>
                    {(catalogs?.complementos ?? []).map((item) => (
                      <option key={item.id} value={item.id}>{item.descripcion ?? item.codigo}</option>
                    ))}
                  </Input>
                  <Input label="Número 2" value={form.numero2} onChange={(event) => field("numero2", event.target.value)} placeholder="116" />
                  <Input label="Complemento 2" as="select" value={form.complemento2Id} onChange={(event) => field("complemento2Id", event.target.value)}>
                    <option value="">(sin complemento)</option>
                    {(catalogs?.complementos ?? []).map((item) => (
                      <option key={item.id} value={item.id}>{item.descripcion ?? item.codigo}</option>
                    ))}
                  </Input>
                  <Input label="Número 3" value={form.numero3} onChange={(event) => field("numero3", event.target.value)} placeholder="82" />
                  <Input label="Complemento 3" as="select" value={form.complemento3Id} onChange={(event) => field("complemento3Id", event.target.value)}>
                    <option value="">(sin complemento)</option>
                    {(catalogs?.complementos ?? []).map((item) => (
                      <option key={item.id} value={item.id}>{item.descripcion ?? item.codigo}</option>
                    ))}
                  </Input>
                </div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cud-text-muted">Datos adicionales · opcionales</p>
                {form.extras.map((extra, index) => (
                  <div key={index} className="flex flex-col gap-3 rounded-md border border-cud-border p-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <Input label={`Tipo de dato ${index + 1}`} as="select" value={extra.tipoComplementoId} onChange={(event) => setExtra(index, "tipoComplementoId", event.target.value)}>
                        {(catalogs?.tiposComplemento ?? [{ id: extra.tipoComplementoId, codigo: extra.tipoComplementoId }]).map((item) => (
                          <option key={item.id} value={item.id}>{item.descripcion ?? item.codigo}</option>
                        ))}
                      </Input>
                    </div>
                    <div className="flex-1">
                      <Input label={`Valor ${index + 1}`} value={extra.texto} onChange={(event) => setExtra(index, "texto", event.target.value)} placeholder="Portal de Granada 3" />
                    </div>
                    <Button type="button" variant="ghost" size="sm" onClick={() => removeExtra(index)}>Quitar</Button>
                  </div>
                ))}
                <Button type="button" variant="secondary" size="sm" onClick={addExtra}>Añadir dato adicional</Button>
                {dialog.item ? <Input label="Estado operativo" as="select" value={form.operationalStatus} onChange={(event) => field("operationalStatus", event.target.value as InventoryForm["operationalStatus"])}><option value="OPERATIONAL">Operativo</option><option value="MAINTENANCE">Mantenimiento</option><option value="INACTIVE">Inactivo</option></Input> : null}
              </>
            ) : null}
            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => setDialog(null)}>Cancelar</Button>
              <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Guardando..." : "Guardar"}</Button>
            </div>
          </form>
        ) : null}
      </MorphingDialog>
    </div>
  );
}
