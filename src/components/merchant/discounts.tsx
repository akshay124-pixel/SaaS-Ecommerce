"use client";

import { useState } from "react";
import { Pencil, Percent, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input, Select, Checkbox } from "@/components/ui/input";
import { SwitchField } from "@/components/ui/menu";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { EmptyState, Table } from "@/components/ui/misc";
import { useAction } from "@/lib/ui/use-action";
import { formatMoney, parseMajor, toMajorString } from "@/lib/money";
import { saveCouponAction, deleteCouponAction } from "@/server/actions/merchant/customers";

export type CouponRow = { id: string; code: string; description: string; type: "PERCENT" | "FIXED"; value: number; minSubtotal: number; maxDiscount: number | null; startsAt: string | null; endsAt: string | null; usageLimit: number | null; perCustomerLimit: number | null; collectionIds: string[]; productIds: string[]; firstOrderOnly: boolean; active: boolean; usedCount: number; discountGiven: number | null };

type Form = { code: string; description: string; type: "PERCENT" | "FIXED"; value: string; minSubtotal: string; maxDiscount: string; startsAt: string; endsAt: string; usageLimit: string; perCustomerLimit: string; collectionIds: string[]; productIds: string[]; firstOrderOnly: boolean; active: boolean };

const major = (m: number | null) => (m ? toMajorString(m).replace(/\.00$/, "") : "");
const localInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const toForm = (c?: CouponRow): Form => ({
  code: c?.code ?? "",
  description: c?.description ?? "",
  type: c?.type ?? "PERCENT",
  value: c ? (c.type === "PERCENT" ? String(c.value / 100) : major(c.value)) : "",
  minSubtotal: major(c?.minSubtotal ?? 0),
  maxDiscount: major(c?.maxDiscount ?? null),
  startsAt: localInput(c?.startsAt ?? null),
  endsAt: localInput(c?.endsAt ?? null),
  usageLimit: c?.usageLimit ? String(c.usageLimit) : "",
  perCustomerLimit: c?.perCustomerLimit ? String(c.perCustomerLimit) : "",
  collectionIds: c?.collectionIds ?? [],
  productIds: c?.productIds ?? [],
  firstOrderOnly: c?.firstOrderOnly ?? false,
  active: c?.active ?? true,
});

function describe(c: CouponRow) {
  const v = c.type === "PERCENT" ? `${c.value / 100}% off` : `${formatMoney(c.value)} off`;
  const parts = [v];
  if (c.minSubtotal) parts.push(`orders over ${formatMoney(c.minSubtotal)}`);
  if (c.type === "PERCENT" && c.maxDiscount) parts.push(`up to ${formatMoney(c.maxDiscount)}`);
  if (c.firstOrderOnly) parts.push("first order only");
  if (c.collectionIds.length || c.productIds.length) parts.push("selected products");
  return parts.join(" · ");
}

function state(c: CouponRow): { label: string; tone: "success" | "neutral" | "warning" | "danger" } {
  const now = Date.now();
  if (!c.active) return { label: "Inactive", tone: "neutral" };
  if (c.endsAt && new Date(c.endsAt).getTime() < now) return { label: "Expired", tone: "neutral" };
  if (c.startsAt && new Date(c.startsAt).getTime() > now) return { label: "Scheduled", tone: "warning" };
  if (c.usageLimit && c.usedCount >= c.usageLimit) return { label: "Used up", tone: "neutral" };
  return { label: "Active", tone: "success" };
}

export function DiscountManager({ storeId, rows, collections, canEdit }: { storeId: string; rows: CouponRow[]; collections: { id: string; name: string }[]; canEdit: boolean }) {
  const [editing, setEditing] = useState<{ id: string | null; f: Form } | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const save = useAction(saveCouponAction, { silent: true, success: "Discount saved", onSuccess: () => setEditing(null) });
  const del = useAction(deleteCouponAction, { success: (d) => (d.deactivated ? "Discount deactivated (it has been used, so history is kept)" : "Discount deleted") });
  const set = (patch: Partial<Form>) => editing && setEditing({ ...editing, f: { ...editing.f, ...patch } });
  const fe = { ...save.fieldErrors, ...errs };

  const submit = () => {
    if (!editing) return;
    const f = editing.f;
    const e: Record<string, string> = {};
    const money = (v: string, k: string) => {
      if (!v.trim()) return null;
      try {
        return parseMajor(v);
      } catch {
        e[k] = "Enter an amount like 500";
        return null;
      }
    };
    const int = (v: string, k: string) => {
      if (!v.trim()) return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1) e[k] = "Whole number of 1 or more";
      return Number.isInteger(n) && n >= 1 ? n : null;
    };
    let value = 0;
    if (f.type === "PERCENT") {
      const pct = Number(f.value);
      if (!Number.isFinite(pct) || pct <= 0 || pct > 100 || Math.round(pct * 100) !== pct * 100) e.value = "Enter a percentage between 0.01 and 100";
      else value = Math.round(pct * 100);
    } else value = money(f.value, "value") ?? 0;
    if (!value && !e.value) e.value = "Required";
    const payload = {
      code: f.code,
      description: f.description,
      type: f.type,
      value,
      minSubtotal: money(f.minSubtotal, "minSubtotal") ?? 0,
      maxDiscount: f.type === "PERCENT" ? money(f.maxDiscount, "maxDiscount") : null,
      startsAt: f.startsAt ? new Date(f.startsAt).toISOString() : null,
      endsAt: f.endsAt ? new Date(f.endsAt).toISOString() : null,
      usageLimit: int(f.usageLimit, "usageLimit"),
      perCustomerLimit: int(f.perCustomerLimit, "perCustomerLimit"),
      productIds: f.productIds,
      collectionIds: f.collectionIds,
      firstOrderOnly: f.firstOrderOnly,
      active: f.active,
    };
    setErrs(e);
    if (Object.keys(e).length) return;
    void save.run(storeId, editing.id, payload);
  };

  return (
    <>
      <div className="mb-4 flex justify-end">
        {canEdit ? (
          <Button onClick={() => { setErrs({}); save.setFieldErrors({}); setEditing({ id: null, f: toForm() }); }}>
            <Plus /> Create discount
          </Button>
        ) : null}
      </div>
      <Card>
        {rows.length ? (
          <Table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Status</th>
                <th className="text-right">Used</th>
                <th className="text-right">Discount given</th>
                {canEdit ? <th className="w-24 text-right">Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const s = state(c);
                return (
                  <tr key={c.id}>
                    <td>
                      <span className="font-mono font-medium">{c.code}</span>
                      <span className="block text-xs text-fg-muted">{describe(c)}</span>
                    </td>
                    <td>
                      <Badge tone={s.tone}>{s.label}</Badge>
                    </td>
                    <td className="text-right tabular-nums">
                      {c.usedCount}
                      {c.usageLimit ? ` / ${c.usageLimit}` : ""}
                    </td>
                    <td className="text-right tabular-nums">{c.discountGiven === null ? "—" : formatMoney(c.discountGiven)}</td>
                    {canEdit ? (
                      <td className="text-right whitespace-nowrap">
                        <Button variant="ghost" size="icon" aria-label={`Edit ${c.code}`} onClick={() => { setErrs({}); save.setFieldErrors({}); setEditing({ id: c.id, f: toForm(c) }); }}>
                          <Pencil />
                        </Button>
                        <ConfirmDialog
                          title={`Delete ${c.code}?`}
                          description="If the code has been used it will be deactivated instead, so order history stays accurate."
                          confirmLabel="Delete"
                          onConfirm={async () => (await del.run(storeId, c.id)).ok}
                          trigger={
                            <Button variant="ghost" size="icon" aria-label={`Delete ${c.code}`}>
                              <Trash2 />
                            </Button>
                          }
                        />
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon={<Percent />} title="No discounts yet" description="Create a code like WELCOME10 to reward first-time buyers or run a sale." />
        )}
      </Card>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing ? (
          <DialogContent title={editing.id ? `Edit ${editing.f.code || "discount"}` : "Create discount"} wide>
            <form
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              {save.error && !Object.keys(save.fieldErrors).length ? <Alert tone="danger">{save.error}</Alert> : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Code" htmlFor="d-code" error={fe.code} hint="Customers type this at checkout" required>
                  <Input id="d-code" className="font-mono uppercase" maxLength={30} value={editing.f.code} onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/\s/g, "") })} />
                </Field>
                <Field label="Internal description" htmlFor="d-desc">
                  <Input id="d-desc" maxLength={200} value={editing.f.description} onChange={(e) => set({ description: e.target.value })} />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Type" htmlFor="d-type">
                  <Select id="d-type" value={editing.f.type} onChange={(e) => set({ type: e.target.value as Form["type"], value: "" })}>
                    <option value="PERCENT">Percentage</option>
                    <option value="FIXED">Fixed amount</option>
                  </Select>
                </Field>
                <Field label={editing.f.type === "PERCENT" ? "Percent off" : "Amount off (₹)"} htmlFor="d-val" error={fe.value} required>
                  <Input id="d-val" inputMode="decimal" value={editing.f.value} onChange={(e) => set({ value: e.target.value })} />
                </Field>
                {editing.f.type === "PERCENT" ? (
                  <Field label="Max discount (₹)" htmlFor="d-max" error={fe.maxDiscount} hint="Optional cap">
                    <Input id="d-max" inputMode="decimal" value={editing.f.maxDiscount} onChange={(e) => set({ maxDiscount: e.target.value })} />
                  </Field>
                ) : null}
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Minimum order (₹)" htmlFor="d-min" error={fe.minSubtotal}>
                  <Input id="d-min" inputMode="decimal" placeholder="0" value={editing.f.minSubtotal} onChange={(e) => set({ minSubtotal: e.target.value })} />
                </Field>
                <Field label="Total uses" htmlFor="d-ul" error={fe.usageLimit} hint="Blank = unlimited">
                  <Input id="d-ul" inputMode="numeric" value={editing.f.usageLimit} onChange={(e) => set({ usageLimit: e.target.value })} />
                </Field>
                <Field label="Uses per customer" htmlFor="d-pcl" error={fe.perCustomerLimit} hint="Blank = unlimited">
                  <Input id="d-pcl" inputMode="numeric" value={editing.f.perCustomerLimit} onChange={(e) => set({ perCustomerLimit: e.target.value })} />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Starts" htmlFor="d-start" hint="Blank = immediately">
                  <Input id="d-start" type="datetime-local" value={editing.f.startsAt} onChange={(e) => set({ startsAt: e.target.value })} />
                </Field>
                <Field label="Ends" htmlFor="d-end" error={fe.endsAt} hint="Blank = never">
                  <Input id="d-end" type="datetime-local" value={editing.f.endsAt} onChange={(e) => set({ endsAt: e.target.value })} />
                </Field>
              </div>
              {collections.length ? (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Applies to</legend>
                  <p className="text-xs text-fg-muted">Leave all unticked to apply to the whole order.</p>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {collections.map((c) => (
                      <Checkbox key={c.id} label={<span className="font-normal">{c.name}</span>} checked={editing.f.collectionIds.includes(c.id)} onChange={(e) => set({ collectionIds: e.target.checked ? [...editing.f.collectionIds, c.id] : editing.f.collectionIds.filter((x) => x !== c.id) })} />
                    ))}
                  </div>
                </fieldset>
              ) : null}
              <div className="space-y-3">
                <SwitchField label="First order only" description="Only customers who have never ordered before (matched by email)" checked={editing.f.firstOrderOnly} onCheckedChange={(firstOrderOnly) => set({ firstOrderOnly })} />
                <SwitchField label="Active" checked={editing.f.active} onCheckedChange={(active) => set({ active })} />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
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
    </>
  );
}
