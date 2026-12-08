"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardFooter } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea, Checkbox } from "@/components/ui/input";
import { Switch, SwitchField } from "@/components/ui/menu";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Table } from "@/components/ui/misc";
import { useAction } from "@/lib/ui/use-action";
import { formatMoney, parseMajor, toMajorString } from "@/lib/money";
import { savePlanAction, setPlanStatusAction, updateThemeAction, updatePlatformSettingsAction, updateTicketAction } from "@/server/actions/admin";

/* ───────── Plans ───────── */

export type PlanRow = {
  id: string; code: string; name: string; description: string; priceMonthly: number; sortOrder: number; isDefaultTrialPlan: boolean; status: string; subscribers: number; version: number;
  features: { customDomain: boolean; premiumThemes: boolean; advancedAnalytics: boolean; advancedBuilder: boolean; staffAccounts: boolean; csvImport: boolean };
  limits: { products: number; staff: number; storageMb: number; pages: number };
};
const FEATURES: [keyof PlanRow["features"], string][] = [["customDomain", "Custom domains"], ["premiumThemes", "Premium themes"], ["advancedAnalytics", "Advanced analytics"], ["advancedBuilder", "Advanced builder"], ["staffAccounts", "Staff accounts"], ["csvImport", "CSV import"]];
const LIMITS: [keyof PlanRow["limits"], string][] = [["products", "Products"], ["staff", "Staff seats"], ["storageMb", "Storage (MB)"], ["pages", "Custom pages"]];
const blank: PlanRow = { id: "", code: "", name: "", description: "", priceMonthly: 0, sortOrder: 0, isDefaultTrialPlan: false, status: "ACTIVE", subscribers: 0, version: 1, features: { customDomain: false, premiumThemes: false, advancedAnalytics: false, advancedBuilder: false, staffAccounts: false, csvImport: false }, limits: { products: 50, staff: 1, storageMb: 500, pages: 5 } };

export function PlansManager({ plans }: { plans: PlanRow[] }) {
  const [edit, setEdit] = useState<PlanRow | null>(null);
  const [price, setPrice] = useState("");
  const save = useAction(savePlanAction, { silent: true, success: "Plan saved", onSuccess: () => setEdit(null) });
  const status = useAction(setPlanStatusAction, { success: "Plan updated" });
  const open = (p: PlanRow) => { setEdit(structuredClone(p)); setPrice(toMajorString(p.priceMonthly)); };
  const lim = (n: number) => (n < 0 ? "Unlimited" : n.toLocaleString("en-IN"));
  return (
    <Card>
      <CardHeader title="Plans" description="Editing a plan bumps its version. Existing subscribers keep their snapshot until their plan is re-assigned or renewed." action={<Button size="sm" onClick={() => open(blank)}><Plus /> New plan</Button>} />
      <Table>
        <thead><tr><th>Plan</th><th className="text-right">Price / month</th><th>Limits</th><th>Features</th><th className="text-right">Subscribers</th><th className="text-right">Actions</th></tr></thead>
        <tbody>
          {plans.map((p) => (
            <tr key={p.id} className={p.status === "ARCHIVED" ? "opacity-60" : ""}>
              <td>
                <span className="font-medium">{p.name}</span> <span className="text-xs text-fg-muted">({p.code} · v{p.version})</span>
                {p.isDefaultTrialPlan ? <Badge tone="info" className="ml-1">Trial plan</Badge> : null}
                {p.status === "ARCHIVED" ? <Badge className="ml-1">Archived</Badge> : null}
              </td>
              <td className="text-right tabular-nums">{formatMoney(p.priceMonthly)}</td>
              <td className="text-xs text-fg-muted">{LIMITS.map(([k, l]) => `${l}: ${lim(p.limits[k])}`).join(" · ")}</td>
              <td className="text-xs text-fg-muted">{FEATURES.filter(([k]) => p.features[k]).map(([, l]) => l).join(", ") || "—"}</td>
              <td className="text-right tabular-nums">{p.subscribers}</td>
              <td className="text-right whitespace-nowrap">
                <Button size="sm" variant="ghost" onClick={() => open(p)}>Edit</Button>
                <Button size="sm" variant="ghost" onClick={() => status.run(p.id, p.status === "ARCHIVED" ? "ACTIVE" : "ARCHIVED")}>{p.status === "ARCHIVED" ? "Restore" : "Archive"}</Button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        {edit ? (
          <DialogContent title={edit.id ? `Edit ${edit.name}` : "New plan"} wide>
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); let paise: number; try { paise = parseMajor(price); } catch { return save.setFieldErrors({ priceMonthly: "Enter a valid amount" }); } const { id, status: _s, subscribers: _n, version: _v, ...input } = edit; void save.run(id || null, { ...input, priceMonthly: paise }); }}>
              {save.error && !Object.keys(save.fieldErrors).length ? <Alert tone="danger">{save.error}</Alert> : null}
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Name" htmlFor="pl-name" error={save.fieldErrors.name}><Input id="pl-name" maxLength={40} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
                <Field label="Code" htmlFor="pl-code" error={save.fieldErrors.code} hint="Lowercase, used in billing records"><Input id="pl-code" maxLength={30} value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value.toLowerCase() })} /></Field>
                <Field label="Price per month (₹)" htmlFor="pl-price" error={save.fieldErrors.priceMonthly}><Input id="pl-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
              </div>
              <Field label="Description" htmlFor="pl-desc"><Textarea id="pl-desc" rows={2} maxLength={200} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Limits <span className="font-normal text-fg-muted">(−1 = unlimited)</span></legend>
                <div className="grid gap-3 sm:grid-cols-4">
                  {LIMITS.map(([k, l]) => (
                    <Field key={k} label={l} htmlFor={`pl-${k}`}><Input id={`pl-${k}`} type="number" min={-1} value={edit.limits[k]} onChange={(e) => setEdit({ ...edit, limits: { ...edit.limits, [k]: Number(e.target.value) } })} /></Field>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Features</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {FEATURES.map(([k, l]) => <Checkbox key={k} label={l} checked={edit.features[k]} onChange={(e) => setEdit({ ...edit, features: { ...edit.features, [k]: e.target.checked } })} />)}
                </div>
              </fieldset>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Sort order" htmlFor="pl-sort"><Input id="pl-sort" type="number" min={0} max={100} value={edit.sortOrder} onChange={(e) => setEdit({ ...edit, sortOrder: Number(e.target.value) })} /></Field>
                <div className="pt-6"><Checkbox label="Use for new-store trials" checked={edit.isDefaultTrialPlan} onChange={(e) => setEdit({ ...edit, isDefaultTrialPlan: e.target.checked })} /></div>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
                <Button type="submit" loading={save.pending}>Save plan</Button>
              </div>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>
    </Card>
  );
}

/* ───────── Themes ───────── */

export type ThemeRow = { id: string; name: string; tagline: string; version: string | number; premium: boolean; enabled: boolean; deprecated: boolean; stores: number };

export function ThemesAdmin({ themes }: { themes: ThemeRow[] }) {
  const act = useAction(updateThemeAction, { success: "Theme updated" });
  return (
    <Card>
      <CardHeader title="Theme catalogue" description="Unavailable themes are hidden from the merchant gallery; stores already using one keep working. Retiring themes are labelled in the gallery." />
      <Table>
        <thead><tr><th>Theme</th><th className="text-right">Stores</th><th className="text-center">Available</th><th className="text-center">Premium</th><th className="text-center">Retiring</th></tr></thead>
        <tbody>
          {themes.map((t) => (
            <tr key={t.id}>
              <td><span className="font-medium">{t.name}</span> <span className="text-xs text-fg-muted">v{t.version}</span><span className="block text-xs text-fg-muted">{t.tagline}</span></td>
              <td className="text-right tabular-nums">{t.stores}</td>
              <td className="text-center"><Switch aria-label={`${t.name} available`} checked={t.enabled} onCheckedChange={(c) => act.run(t.id, { enabled: c })} /></td>
              <td className="text-center"><Switch aria-label={`${t.name} premium`} checked={t.premium} onCheckedChange={(c) => act.run(t.id, { premium: c })} /></td>
              <td className="text-center"><Switch aria-label={`${t.name} retiring`} checked={t.deprecated} onCheckedChange={(c) => act.run(t.id, { deprecated: c })} /></td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Card>
  );
}

/* ───────── Platform settings ───────── */

export type PlatformSettingsForm = { brandName: string; supportEmail: string; supportPhone: string; trialDays: number; graceDays: number; registrationOpen: boolean; maintenanceNotice: string; announcement: string };

export function PlatformSettingsEditor({ initial }: { initial: PlatformSettingsForm }) {
  const [v, setV] = useState(initial);
  const act = useAction(updatePlatformSettingsAction, { success: "Settings saved" });
  const f = act.fieldErrors;
  return (
    <Card>
      <form onSubmit={(e) => { e.preventDefault(); void act.run(v); }}>
        <CardBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Platform name" htmlFor="ps-brand" error={f.brandName}><Input id="ps-brand" maxLength={40} value={v.brandName} onChange={(e) => setV({ ...v, brandName: e.target.value })} /></Field>
            <Field label="Support email" htmlFor="ps-email" error={f.supportEmail}><Input id="ps-email" type="email" value={v.supportEmail} onChange={(e) => setV({ ...v, supportEmail: e.target.value })} /></Field>
            <Field label="Support phone" htmlFor="ps-phone"><Input id="ps-phone" maxLength={20} value={v.supportPhone} onChange={(e) => setV({ ...v, supportPhone: e.target.value })} /></Field>
            <Field label="Free trial (days)" htmlFor="ps-trial" error={f.trialDays} hint="Applies to stores created from now on"><Input id="ps-trial" type="number" min={0} max={90} value={v.trialDays} onChange={(e) => setV({ ...v, trialDays: Number(e.target.value) })} /></Field>
            <Field label="Grace period after expiry (days)" htmlFor="ps-grace" error={f.graceDays}><Input id="ps-grace" type="number" min={0} max={30} value={v.graceDays} onChange={(e) => setV({ ...v, graceDays: Number(e.target.value) })} /></Field>
          </div>
          <SwitchField label="Allow new merchant sign-ups" checked={v.registrationOpen} onCheckedChange={(c) => setV({ ...v, registrationOpen: c })} />
          <Field label="Dashboard announcement" htmlFor="ps-ann" hint="Shown as a banner on every merchant dashboard. Leave empty to hide."><Textarea id="ps-ann" rows={2} maxLength={300} value={v.announcement} onChange={(e) => setV({ ...v, announcement: e.target.value })} /></Field>
          <Field label="Maintenance notice" htmlFor="ps-maint" hint="Shown instead of the announcement while set."><Textarea id="ps-maint" rows={2} maxLength={300} value={v.maintenanceNotice} onChange={(e) => setV({ ...v, maintenanceNotice: e.target.value })} /></Field>
        </CardBody>
        <CardFooter className="flex justify-end"><Button type="submit" loading={act.pending}>Save settings</Button></CardFooter>
      </form>
    </Card>
  );
}

/* ───────── Support ───────── */

export type TicketRow = { id: string; storeId: string; storeName: string; subject: string; status: string; priority: string; adminNotes: string; updatedAt: string; messages: { authorType: string; body: string; createdAt: string }[] };

export function TicketDesk({ tickets }: { tickets: TicketRow[] }) {
  const [openId, setOpenId] = useState<string | null>(tickets[0]?.id ?? null);
  const t = tickets.find((x) => x.id === openId) ?? null;
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState(t?.status ?? "PENDING");
  const [notes, setNotes] = useState(t?.adminNotes ?? "");
  const act = useAction(updateTicketAction, { success: "Ticket updated", onSuccess: () => setReply("") });
  const pick = (x: TicketRow) => { setOpenId(x.id); setStatus(x.status === "OPEN" ? "PENDING" : x.status); setNotes(x.adminNotes); setReply(""); };
  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <Card>
        <ul className="divide-y divide-border">
          {tickets.map((x) => (
            <li key={x.id}>
              <button type="button" onClick={() => pick(x)} aria-current={x.id === openId ? "true" : undefined} className={`w-full px-4 py-3 text-left ${x.id === openId ? "bg-brand-soft" : "hover:bg-surface-2"}`}>
                <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-medium">{x.subject}</span><Badge tone={x.status === "OPEN" ? "warning" : x.status === "PENDING" ? "info" : "neutral"}>{x.status.toLowerCase()}</Badge></span>
                <span className="block text-xs text-fg-muted">{x.storeName} · {x.priority.toLowerCase()} priority</span>
              </button>
            </li>
          ))}
          {!tickets.length ? <li className="px-4 py-6 text-center text-sm text-fg-muted">No tickets.</li> : null}
        </ul>
      </Card>
      {t ? (
        <Card>
          <CardHeader title={t.subject} description={t.storeName} />
          <CardBody className="space-y-4">
            <ol className="space-y-3">
              {t.messages.map((m, i) => (
                <li key={i} className={`rounded-lg p-3 text-sm whitespace-pre-wrap ${m.authorType === "PLATFORM" ? "ml-8 bg-brand-soft" : "mr-8 bg-surface-2"}`}>
                  <span className="mb-1 block text-xs text-fg-muted">{m.authorType === "PLATFORM" ? "Support" : "Merchant"} · {new Date(m.createdAt).toLocaleString("en-IN")}</span>
                  {m.body}
                </li>
              ))}
            </ol>
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void act.run(t.id, { reply, status, adminNotes: notes }); }}>
              <Field label="Reply to merchant" htmlFor="tk-reply" hint="The merchant gets an inbox notification."><Textarea id="tk-reply" rows={4} maxLength={5000} value={reply} onChange={(e) => setReply(e.target.value)} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Status" htmlFor="tk-status"><Select id="tk-status" value={status} onChange={(e) => setStatus(e.target.value)}>{["OPEN", "PENDING", "RESOLVED", "CLOSED"].map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}</Select></Field>
                <Field label="Internal notes (not visible to merchant)" htmlFor="tk-notes"><Input id="tk-notes" maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
              </div>
              <div className="flex justify-end"><Button type="submit" loading={act.pending}>{reply.trim() ? "Send reply" : "Update ticket"}</Button></div>
            </form>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

