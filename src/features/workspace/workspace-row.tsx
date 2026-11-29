import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";
import type { DemoRow } from "./demo-data";

export function WorkspaceRow({
  row,
  onAction,
  layout,
}: Readonly<{
  row: DemoRow;
  onAction: (row: DemoRow) => void;
  layout: "table" | "list";
}>) {
  const actionLabel = row.action ?? "Ver detalle";
  const status = row.status ? <StatusBadge tone={row.status.tone} label={row.status.label} /> : <span className="text-cud-text-muted">—</span>;

  if (layout === "list") {
    return (
      <li className="space-y-3 py-4 first:pt-0 last:pb-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium text-cud-text">{row.primary}</p>
            <p className="mt-1 break-words font-mono text-[10px] text-cud-text-muted">
              {row.id} · {row.secondary}
            </p>
          </div>
          {status}
        </div>
        <Button variant="secondary" className="w-full" onClick={() => onAction(row)}>
          {actionLabel}
        </Button>
      </li>
    );
  }

  return (
    <tr className="border-b border-cud-border/70 last:border-0">
      <th scope="row" className="px-2 py-4 font-mono text-xs font-medium text-cud-text">
        {row.id}
      </th>
      <td className="max-w-[360px] px-2 py-4">
        <span className="block font-medium text-cud-text">{row.primary}</span>
        <span className="mt-1 block text-xs text-cud-text-muted">{row.secondary}</span>
      </td>
      <td className="px-2 py-4">{status}</td>
      <td className="px-2 py-4 text-right">
        <Button variant="ghost" className="min-h-11 px-3 text-sm" onClick={() => onAction(row)}>
          {actionLabel}
        </Button>
      </td>
    </tr>
  );
}
