"use client";

import Link from "next/link";
import { useState } from "react";
import { History, Package, Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Table } from "@/components/ui/misc";
import { useAction } from "@/lib/ui/use-action";
import { adjustInventoryAction, listMovementsAction } from "@/server/actions/merchant/catalog";

type Row = { id: string; productId: string; name: string; image: string | null; title: string; sku: string; onHand: number; reserved: number; available: number; low: number };
type Movement = { id: string; delta: number; reservedDelta: number; reason: string; note: string; at: string };

const REASON: Record<string, string> = { INITIAL: "Initial stock", ADJUSTMENT: "Adjustment", RESTOCK: "Restock", ORDER_RESERVED: "Reserved by order", ORDER_SHIPPED: "Shipped", ORDER_RELEASED: "Released (cancelled)", RETURN_RESTOCKED: "Return restocked", RTO_RESTOCKED: "RTO restocked", IMPORT: "CSV import" };

export function InventoryTable({ storeId, rows, canEdit }: { storeId: string; rows: Row[]; canEdit: boolean }) {
  const [adjust, setAdjust] = useState<Row | null>(null);
  const [mode, setMode] = useState<"delta" | "set">("delta");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState<"ADJUSTMENT" | "RESTOCK">("RESTOCK");
  const [note, setNote] = useState("");
  const [history, setHistory] = useState<{ row: Row; items: Movement[] | null } | null>(null);
  const save = useAction(adjustInventoryAction, { silent: true, success: (d) => `Stock updated: ${d.onHand} on hand`, onSuccess: () => setAdjust(null) });

  if (!rows.length) return <EmptyState icon={<Warehouse />} title="Nothing to show" description="No variants match this view." />;

  const open = (r: Row) => {
    setAdjust(r);
    setMode("delta");
    setValue("");
    setReason("RESTOCK");
    setNote("");
    save.setFieldErrors({});
  };
  const showHistory = async (r: Row) => {
    setHistory({ row: r, items: null });
    const res = await listMovementsAction(storeId, r.id);
    setHistory({ row: r, items: res.ok ? res.data : [] });
  };
  const n = Number.parseInt(value, 10);
  const target = adjust && Number.isFinite(n) ? (mode === "set" ? n : adjust.onHand + n) : null;

  return (
    <>
      <Table>
        <thead>
          <tr>
            <th>Product</th>
            <th>SKU</th>
            <th className="text-right">On hand</th>
            <th className="text-right">Reserved</th>
            <th className="text-right">Available</th>
            <th className="w-40 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <Link href={`/merchant/${storeId}/products/${r.productId}`} className="flex items-center gap-3 hover:text-brand">
                  <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-surface-2 text-fg-subtle">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {r.image ? <img src={r.image} alt="" className="size-full object-cover" /> : <Package className="size-4" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.name}</span>
                    {r.title !== "Default" ? <span className="block text-xs text-fg-muted">{r.title}</span> : null}
                  </span>
                </Link>
              </td>
              <td className="text-fg-muted">{r.sku || "—"}</td>
              <td className="text-right tabular-nums">{r.onHand}</td>
              <td className="text-right tabular-nums text-fg-muted">{r.reserved}</td>
              <td className="text-right tabular-nums">{r.available <= 0 ? <Badge tone="danger">Out</Badge> : r.available <= r.low ? <Badge tone="warning">{r.available} low</Badge> : r.available}</td>
              <td className="text-right whitespace-nowrap">
                <Button variant="ghost" size="icon" aria-label={`Stock history for ${r.name} ${r.title}`} onClick={() => showHistory(r)}>
                  <History />
                </Button>
                {canEdit ? (
                  <Button variant="outline" size="sm" onClick={() => open(r)}>
                    Adjust
                  </Button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>

      <Dialog open={!!adjust} onOpenChange={(o) => !o && setAdjust(null)}>
        {adjust ? (
          <DialogContent title="Adjust stock" description={`${adjust.name}${adjust.title !== "Default" ? ` — ${adjust.title}` : ""}. ${adjust.onHand} on hand, ${adjust.reserved} reserved.`}>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!Number.isFinite(n)) return save.setFieldErrors({ value: "Enter a whole number" });
                void save.run(storeId, { variantId: adjust.id, mode, value: n, reason: mode === "set" ? "ADJUSTMENT" : reason, note });
              }}
            >
              <div className="flex gap-1 rounded-lg bg-surface-2 p-1" role="radiogroup" aria-label="Adjustment type">
                {(["delta", "set"] as const).map((m) => (
                  <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={mode === m ? "flex-1 rounded-md bg-surface px-3 py-1.5 text-sm font-medium shadow-sm" : "flex-1 rounded-md px-3 py-1.5 text-sm text-fg-muted"}>
                    {m === "delta" ? "Add / remove" : "Set exact count"}
                  </button>
                ))}
              </div>
              <Field label={mode === "delta" ? "Quantity change" : "New on-hand count"} htmlFor="inv-v" hint={mode === "delta" ? "Use a negative number to remove stock, e.g. -2" : undefined} error={save.fieldErrors.value ?? save.error}>
                <Input id="inv-v" autoFocus inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d-]/g, ""))} />
              </Field>
              {mode === "delta" ? (
                <Field label="Reason" htmlFor="inv-r">
                  <Select id="inv-r" value={reason} onChange={(e) => setReason(e.target.value as "ADJUSTMENT" | "RESTOCK")}>
                    <option value="RESTOCK">Restock (received goods)</option>
                    <option value="ADJUSTMENT">Correction (damage, count error…)</option>
                  </Select>
                </Field>
              ) : null}
              <Field label="Note" htmlFor="inv-n" hint="Optional, kept in the stock history">
                <Input id="inv-n" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
              {target !== null ? <p className="text-sm text-fg-muted">New on hand: <strong className={target < adjust.reserved ? "text-danger" : "text-fg"}>{target}</strong></p> : null}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setAdjust(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={save.pending}>
                  Save
                </Button>
              </div>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>

      <Dialog open={!!history} onOpenChange={(o) => !o && setHistory(null)}>
        {history ? (
          <DialogContent title="Stock history" description={`${history.row.name}${history.row.title !== "Default" ? ` — ${history.row.title}` : ""} (last 50 movements)`}>
            {history.items === null ? (
              <p className="py-6 text-center text-sm text-fg-muted">Loading…</p>
            ) : history.items.length ? (
              <ul className="max-h-96 divide-y divide-border overflow-y-auto text-sm">
                {history.items.map((m) => (
                  <li key={m.id} className="flex items-start justify-between gap-3 py-2">
                    <span>
                      <span className="font-medium">{REASON[m.reason] ?? m.reason}</span>
                      {m.note ? <span className="block text-xs text-fg-muted">{m.note}</span> : null}
                      <span className="block text-xs text-fg-subtle">{new Date(m.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
                    </span>
                    <span className="text-right tabular-nums">
                      {m.delta ? <span className={m.delta > 0 ? "text-success" : "text-danger"}>{m.delta > 0 ? `+${m.delta}` : m.delta} on hand</span> : null}
                      {m.reservedDelta ? <span className="block text-xs text-fg-muted">{m.reservedDelta > 0 ? `+${m.reservedDelta}` : m.reservedDelta} reserved</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm text-fg-muted">No movements recorded.</p>
            )}
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
