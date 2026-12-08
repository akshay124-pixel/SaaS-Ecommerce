"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardFooter } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SwitchField } from "@/components/ui/menu";
import { Alert } from "@/components/ui/alert";
import { useAction } from "@/lib/ui/use-action";
import { parseMajor, toMajorString } from "@/lib/money";
import { INDIAN_STATES, TIMEZONES, BUSINESS_CATEGORIES } from "@/config/store";
import { FONT_IDS, FONT_LABELS } from "@/features/themes/settings";
import { updateStoreProfileAction, updateBrandingAction, updateSettingsAction } from "@/server/actions/merchant/store";
import { ImageField, type PickedImage } from "./media-picker";

const major = (m: number | null | undefined) => (m ? toMajorString(m).replace(/\.00$/, "") : "");
function toMinor(v: string, key: string, errs: Record<string, string>, allowBlank = true): number | null {
  if (!v.trim()) {
    if (!allowBlank) errs[key] = "Required";
    return allowBlank ? null : 0;
  }
  try {
    return parseMajor(v);
  } catch {
    errs[key] = "Enter an amount like 49 or 49.50";
    return 0;
  }
}
const int = (v: string) => (Number.isInteger(Number(v)) ? Number(v) : NaN);

/** Card wrapper with a save footer and server/field error display. */
function SettingsCard({ title, description, children, onSave, pending, error, dirty = true }: { title: string; description?: string; children: React.ReactNode; onSave: () => void; pending: boolean; error: string | null; dirty?: boolean }) {
  return (
    <Card>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
      >
        <CardHeader title={title} description={description} />
        <CardBody className="space-y-4">
          {error ? <Alert tone="danger">{error}</Alert> : null}
          {children}
        </CardBody>
        <CardFooter className="flex justify-end">
          <Button type="submit" loading={pending} disabled={!dirty}>
            Save
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

/* ───────── General: store profile ───────── */

export function ProfileSettings({ storeId, initial }: { storeId: string; initial: { name: string; description: string; email: string; phone: string; timezone: string; category: string } }) {
  const [v, setV] = useState(initial);
  const act = useAction(updateStoreProfileAction, { silent: true, success: "Store details saved" });
  const f = act.fieldErrors;
  return (
    <SettingsCard title="Store details" description="Shown to customers and used on order emails." onSave={() => act.run(storeId, v)} pending={act.pending} error={Object.keys(f).length ? null : act.error}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Store name" htmlFor="s-name" error={f.name} required>
          <Input id="s-name" maxLength={80} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label="Category" htmlFor="s-cat">
          <Select id="s-cat" value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })}>
            {BUSINESS_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Store email" htmlFor="s-email" error={f.email} required>
          <Input id="s-email" type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        </Field>
        <Field label="Store phone" htmlFor="s-phone" error={f.phone} required>
          <Input id="s-phone" type="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} />
        </Field>
        <Field label="Timezone" htmlFor="s-tz" hint="Used for order dates and analytics days">
          <Select id="s-tz" value={v.timezone} onChange={(e) => setV({ ...v, timezone: e.target.value })}>
            {TIMEZONES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Short description" htmlFor="s-desc" error={f.description} hint="Used in search results and social previews when no SEO description is set.">
        <Textarea id="s-desc" maxLength={500} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
      </Field>
    </SettingsCard>
  );
}

/* ───────── General: business & invoice details ───────── */

type Address = { name: string; phone: string; line1: string; line2: string; landmark: string; city: string; state: string; pincode: string };
export function BusinessSettings({ storeId, initial }: { storeId: string; initial: { legalName: string; gstin: string; supportEmail: string; supportPhone: string; whatsapp: string; invoicePrefix: string; address: Address | null } }) {
  const [v, setV] = useState(initial);
  const [addr, setAddr] = useState<Address>(initial.address ?? { name: "", phone: "", line1: "", line2: "", landmark: "", city: "", state: "", pincode: "" });
  const act = useAction(updateSettingsAction, { silent: true, success: "Business details saved" });
  const f = act.fieldErrors;
  const hasAddr = Boolean(addr.line1 || addr.city || addr.pincode);
  return (
    <SettingsCard title="Business details" description="Your legal and support details. A pickup address is required before you can publish." onSave={() => act.run(storeId, "business", { ...v, address: hasAddr ? { ...addr, country: "IN" } : null })} pending={act.pending} error={Object.keys(f).length ? null : act.error}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Legal business name" htmlFor="b-legal" error={f.legalName}>
          <Input id="b-legal" maxLength={120} value={v.legalName} onChange={(e) => setV({ ...v, legalName: e.target.value })} />
        </Field>
        <Field label="GSTIN" htmlFor="b-gst" error={f.gstin} hint="Optional. Printed on invoices.">
          <Input id="b-gst" maxLength={15} className="uppercase" value={v.gstin} onChange={(e) => setV({ ...v, gstin: e.target.value.toUpperCase() })} />
        </Field>
        <Field label="Support email" htmlFor="b-se" error={f.supportEmail}>
          <Input id="b-se" type="email" value={v.supportEmail} onChange={(e) => setV({ ...v, supportEmail: e.target.value })} />
        </Field>
        <Field label="Support phone" htmlFor="b-sp" error={f.supportPhone}>
          <Input id="b-sp" type="tel" maxLength={20} value={v.supportPhone} onChange={(e) => setV({ ...v, supportPhone: e.target.value })} />
        </Field>
        <Field label="WhatsApp number" htmlFor="b-wa" error={f.whatsapp} hint="With country code, e.g. 919876543210">
          <Input id="b-wa" inputMode="tel" maxLength={16} value={v.whatsapp} onChange={(e) => setV({ ...v, whatsapp: e.target.value })} />
        </Field>
        <Field label="Invoice prefix" htmlFor="b-ip" error={f.invoicePrefix}>
          <Input id="b-ip" maxLength={10} className="uppercase" value={v.invoicePrefix} onChange={(e) => setV({ ...v, invoicePrefix: e.target.value.toUpperCase() })} />
        </Field>
      </div>
      <fieldset className="space-y-4 border-t border-border pt-4">
        <legend className="pt-4 text-sm font-medium">Business / pickup address</legend>
        <Field label="Address line 1" htmlFor="b-l1" error={f["address.line1"]}>
          <Input id="b-l1" maxLength={200} value={addr.line1} onChange={(e) => setAddr({ ...addr, line1: e.target.value })} />
        </Field>
        <Field label="Address line 2" htmlFor="b-l2">
          <Input id="b-l2" maxLength={200} value={addr.line2} onChange={(e) => setAddr({ ...addr, line2: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="City" htmlFor="b-city" error={f["address.city"]}>
            <Input id="b-city" maxLength={80} value={addr.city} onChange={(e) => setAddr({ ...addr, city: e.target.value })} />
          </Field>
          <Field label="State" htmlFor="b-state" error={f["address.state"]}>
            <Select id="b-state" value={addr.state} onChange={(e) => setAddr({ ...addr, state: e.target.value })}>
              <option value="">Choose…</option>
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="PIN code" htmlFor="b-pin" error={f["address.pincode"]}>
            <Input id="b-pin" inputMode="numeric" maxLength={6} value={addr.pincode} onChange={(e) => setAddr({ ...addr, pincode: e.target.value.replace(/\D/g, "") })} />
          </Field>
        </div>
      </fieldset>
    </SettingsCard>
  );
}

/* ───────── Branding ───────── */

export function BrandingSettings({ storeId, initial }: { storeId: string; initial: { logo: PickedImage | null; favicon: PickedImage | null; description: string; primary: string; secondary: string; headingFont: string; bodyFont: string } }) {
  const [v, setV] = useState(initial);
  const act = useAction(updateBrandingAction, { silent: true, success: "Branding saved to your website draft. Publish to make it live." });
  const f = act.fieldErrors;
  const ref = (m: PickedImage | null) => (m ? { url: m.url, assetId: m.assetId } : null);
  return (
    <SettingsCard title="Brand identity" description="Logo, colours and fonts used across your theme. Changes go to your website draft." onSave={() => act.run(storeId, { ...v, logo: ref(v.logo), favicon: ref(v.favicon) })} pending={act.pending} error={Object.keys(f).length ? null : act.error}>
      <div className="grid gap-6 sm:grid-cols-2">
        <ImageField storeId={storeId} folder="branding" label="Logo" aspect="aspect-[3/2]" value={v.logo} onChange={(logo) => setV({ ...v, logo })} />
        <ImageField storeId={storeId} folder="branding" label="Favicon (square)" value={v.favicon} onChange={(favicon) => setV({ ...v, favicon })} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {(["primary", "secondary"] as const).map((k) => (
          <Field key={k} label={k === "primary" ? "Primary colour" : "Accent colour"} htmlFor={`br-${k}`} error={f[k]} hint={k === "primary" ? "Buttons and links" : "Highlights and badges"}>
            <div className="flex gap-2">
              <input type="color" aria-label={`${k} colour picker`} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} className="h-9 w-12 cursor-pointer rounded-lg border border-border-strong bg-surface p-1" />
              <Input id={`br-${k}`} maxLength={7} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
            </div>
          </Field>
        ))}
        {(["headingFont", "bodyFont"] as const).map((k) => (
          <Field key={k} label={k === "headingFont" ? "Heading font" : "Body font"} htmlFor={`br-${k}`}>
            <Select id={`br-${k}`} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })}>
              {FONT_IDS.map((id) => (
                <option key={id} value={id}>
                  {FONT_LABELS[id]}
                </option>
              ))}
            </Select>
          </Field>
        ))}
      </div>
      <Field label="Brand description" htmlFor="br-desc" error={f.description}>
        <Textarea id="br-desc" maxLength={500} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
      </Field>
    </SettingsCard>
  );
}

/* ───────── Shipping ───────── */

type Zone = { name: string; states: string[]; rate: string; freeAbove: string };
export function ShippingSettings({ storeId, initial }: { storeId: string; initial: { flatRate: number; freeAbove: number | null; processingDays: number; deliveryDaysMin: number; deliveryDaysMax: number; serviceability: string; pincodePrefixes: string[]; states: string[]; zones: { name: string; states: string[]; rate: number; freeAbove: number | null }[] } }) {
  const [v, setV] = useState({
    flatRate: major(initial.flatRate),
    freeAbove: major(initial.freeAbove),
    processingDays: String(initial.processingDays),
    deliveryDaysMin: String(initial.deliveryDaysMin),
    deliveryDaysMax: String(initial.deliveryDaysMax),
    serviceability: initial.serviceability,
    prefixes: initial.pincodePrefixes.join(", "),
    states: initial.states,
    zones: initial.zones.map((z) => ({ name: z.name, states: z.states, rate: major(z.rate), freeAbove: major(z.freeAbove) })) as Zone[],
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const act = useAction(updateSettingsAction, { silent: true, success: "Shipping saved" });
  const f = { ...act.fieldErrors, ...errs };
  const save = () => {
    const e: Record<string, string> = {};
    const payload = {
      flatRate: toMinor(v.flatRate, "flatRate", e) ?? 0,
      freeAbove: toMinor(v.freeAbove, "freeAbove", e),
      processingDays: int(v.processingDays),
      deliveryDaysMin: int(v.deliveryDaysMin),
      deliveryDaysMax: int(v.deliveryDaysMax),
      serviceability: v.serviceability,
      pincodePrefixes: v.prefixes.split(/[\s,]+/).filter(Boolean),
      states: v.states,
      zones: v.zones.map((z, i) => ({ name: z.name, states: z.states, rate: toMinor(z.rate, `zones.${i}.rate`, e) ?? 0, freeAbove: toMinor(z.freeAbove, `zones.${i}.freeAbove`, e) })),
    };
    for (const k of ["processingDays", "deliveryDaysMin", "deliveryDaysMax"] as const) if (Number.isNaN(payload[k])) e[k] = "Whole number";
    setErrs(e);
    if (!Object.keys(e).length) void act.run(storeId, "shipping", payload);
  };
  const toggleState = (list: string[], s: string) => (list.includes(s) ? list.filter((x) => x !== s) : [...list, s]);
  return (
    <SettingsCard title="Shipping" description="Rates are charged per order. Zones override the default rate for the states they cover." onSave={save} pending={act.pending} error={Object.keys(f).length ? null : act.error}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Default shipping fee (₹)" htmlFor="sh-flat" error={f.flatRate} hint="0 for free shipping">
          <Input id="sh-flat" inputMode="decimal" value={v.flatRate} placeholder="0" onChange={(e) => setV({ ...v, flatRate: e.target.value })} />
        </Field>
        <Field label="Free shipping above (₹)" htmlFor="sh-free" error={f.freeAbove} hint="Blank = never free">
          <Input id="sh-free" inputMode="decimal" value={v.freeAbove} onChange={(e) => setV({ ...v, freeAbove: e.target.value })} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Processing days" htmlFor="sh-proc" error={f.processingDays}>
          <Input id="sh-proc" inputMode="numeric" value={v.processingDays} onChange={(e) => setV({ ...v, processingDays: e.target.value })} />
        </Field>
        <Field label="Delivery days (min)" htmlFor="sh-dmin" error={f.deliveryDaysMin}>
          <Input id="sh-dmin" inputMode="numeric" value={v.deliveryDaysMin} onChange={(e) => setV({ ...v, deliveryDaysMin: e.target.value })} />
        </Field>
        <Field label="Delivery days (max)" htmlFor="sh-dmax" error={f.deliveryDaysMax}>
          <Input id="sh-dmax" inputMode="numeric" value={v.deliveryDaysMax} onChange={(e) => setV({ ...v, deliveryDaysMax: e.target.value })} />
        </Field>
      </div>
      <Field label="Where do you deliver?" htmlFor="sh-svc">
        <Select id="sh-svc" value={v.serviceability} onChange={(e) => setV({ ...v, serviceability: e.target.value })}>
          <option value="ALL_INDIA">All of India</option>
          <option value="STATES">Selected states</option>
          <option value="PINCODE_PREFIXES">Selected PIN code areas</option>
        </Select>
      </Field>
      {v.serviceability === "PINCODE_PREFIXES" ? (
        <Field label="PIN code prefixes" htmlFor="sh-pre" error={f.pincodePrefixes} hint="Comma separated, e.g. 560, 5600, 110001">
          <Textarea id="sh-pre" className="min-h-16" value={v.prefixes} onChange={(e) => setV({ ...v, prefixes: e.target.value })} />
        </Field>
      ) : null}
      {v.serviceability === "STATES" ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">States you deliver to</legend>
          {f.states ? <p className="mb-2 text-sm text-danger">{f.states}</p> : null}
          <div className="grid max-h-56 grid-cols-2 gap-1 overflow-y-auto rounded-lg border border-border p-2 text-sm sm:grid-cols-3">
            {INDIAN_STATES.map((s) => (
              <label key={s} className="flex items-center gap-2">
                <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={v.states.includes(s)} onChange={() => setV({ ...v, states: toggleState(v.states, s) })} />
                {s}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="space-y-3 border-t border-border pt-4">
        <p className="text-sm font-medium">Shipping zones (optional)</p>
        {v.zones.map((z, i) => (
          <div key={i} className="space-y-3 rounded-lg border border-border p-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_140px_140px_auto]">
              <Input aria-label="Zone name" placeholder="e.g. North-East" maxLength={60} value={z.name} onChange={(e) => setV({ ...v, zones: v.zones.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
              <Input aria-label="Zone rate (₹)" placeholder="Rate ₹" inputMode="decimal" value={z.rate} onChange={(e) => setV({ ...v, zones: v.zones.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)) })} />
              <Input aria-label="Zone free above (₹)" placeholder="Free above ₹" inputMode="decimal" value={z.freeAbove} onChange={(e) => setV({ ...v, zones: v.zones.map((x, j) => (j === i ? { ...x, freeAbove: e.target.value } : x)) })} />
              <Button type="button" variant="ghost" size="icon" aria-label="Remove zone" onClick={() => setV({ ...v, zones: v.zones.filter((_, j) => j !== i) })}>
                <Trash2 />
              </Button>
            </div>
            <details className="text-sm">
              <summary className="cursor-pointer text-fg-muted">{z.states.length ? `${z.states.length} state(s): ${z.states.slice(0, 3).join(", ")}${z.states.length > 3 ? "…" : ""}` : "Choose states"}</summary>
              <div className="mt-2 grid max-h-48 grid-cols-2 gap-1 overflow-y-auto sm:grid-cols-3">
                {INDIAN_STATES.map((s) => (
                  <label key={s} className="flex items-center gap-2">
                    <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={z.states.includes(s)} onChange={() => setV({ ...v, zones: v.zones.map((x, j) => (j === i ? { ...x, states: toggleState(x.states, s) } : x)) })} />
                    {s}
                  </label>
                ))}
              </div>
            </details>
            {f[`zones.${i}.states`] || f[`zones.${i}.name`] || f[`zones.${i}.rate`] ? <p className="text-sm text-danger">{f[`zones.${i}.states`] ?? f[`zones.${i}.name`] ?? f[`zones.${i}.rate`]}</p> : null}
          </div>
        ))}
        {v.zones.length < 10 ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setV({ ...v, zones: [...v.zones, { name: "", states: [], rate: "", freeAbove: "" }] })}>
            <Plus /> Add zone
          </Button>
        ) : null}
      </div>
    </SettingsCard>
  );
}

/* ───────── Payments (COD) ───────── */

export function CodSettings({ storeId, initial }: { storeId: string; initial: { enabled: boolean; minOrder: number; maxOrder: number; fee: number } }) {
  const [v, setV] = useState({ enabled: initial.enabled, minOrder: major(initial.minOrder), maxOrder: major(initial.maxOrder), fee: major(initial.fee) });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const act = useAction(updateSettingsAction, { silent: true, success: "Payment settings saved" });
  const f = { ...act.fieldErrors, ...errs };
  return (
    <SettingsCard
      title="Cash on delivery"
      description="Start Now currently supports COD only. Online payments are not available yet."
      onSave={() => {
        const e: Record<string, string> = {};
        const payload = { enabled: v.enabled, minOrder: toMinor(v.minOrder, "minOrder", e) ?? 0, maxOrder: toMinor(v.maxOrder, "maxOrder", e, false) ?? 0, fee: toMinor(v.fee, "fee", e) ?? 0 };
        setErrs(e);
        if (!Object.keys(e).length) void act.run(storeId, "cod", payload);
      }}
      pending={act.pending}
      error={Object.keys(f).length ? null : act.error}
    >
      <SwitchField label="Accept cash on delivery" description="If off, customers cannot check out." checked={v.enabled} onCheckedChange={(enabled) => setV({ ...v, enabled })} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Minimum order (₹)" htmlFor="cod-min" error={f.minOrder}>
          <Input id="cod-min" inputMode="decimal" placeholder="0" value={v.minOrder} onChange={(e) => setV({ ...v, minOrder: e.target.value })} />
        </Field>
        <Field label="Maximum order (₹)" htmlFor="cod-max" error={f.maxOrder} hint="Limit your cash risk">
          <Input id="cod-max" inputMode="decimal" value={v.maxOrder} onChange={(e) => setV({ ...v, maxOrder: e.target.value })} />
        </Field>
        <Field label="COD fee (₹)" htmlFor="cod-fee" error={f.fee} hint="Added to the order total">
          <Input id="cod-fee" inputMode="decimal" placeholder="0" value={v.fee} onChange={(e) => setV({ ...v, fee: e.target.value })} />
        </Field>
      </div>
    </SettingsCard>
  );
}

/* ───────── Checkout & policies ───────── */

export function CheckoutSettings({ storeId, initial }: { storeId: string; initial: { guestCheckout: boolean; orderNotes: boolean; returnsEnabled: boolean; returnWindowDays: number; customerCanCancelUntil: string; reviewsEnabled: boolean; reviewsAutoApprove: boolean; orderEmailsToMerchant: boolean; lowStockEmails: boolean } }) {
  const [v, setV] = useState({ ...initial, returnWindowDays: String(initial.returnWindowDays) });
  const act = useAction(updateSettingsAction, { silent: true, success: "Checkout settings saved" });
  const f = act.fieldErrors;
  const sw = (k: keyof typeof initial, label: string, description?: string) => <SwitchField label={label} description={description} checked={Boolean(v[k as keyof typeof v])} onCheckedChange={(c) => setV({ ...v, [k]: c })} />;
  return (
    <SettingsCard title="Checkout, orders & reviews" onSave={() => act.run(storeId, "checkout", { ...v, returnWindowDays: int(v.returnWindowDays) })} pending={act.pending} error={Object.keys(f).length ? null : act.error}>
      {sw("guestCheckout", "Guest checkout", "Let customers order without creating an account")}
      {sw("orderNotes", "Order notes", "Customers can add a note at checkout")}
      <Field label="Customers can cancel until" htmlFor="co-cancel">
        <Select id="co-cancel" value={v.customerCanCancelUntil} onChange={(e) => setV({ ...v, customerCanCancelUntil: e.target.value })}>
          <option value="PLACED">The order is confirmed</option>
          <option value="CONFIRMED">The order is processing</option>
          <option value="PROCESSING">The order is packed</option>
          <option value="NEVER">Never (contact the store)</option>
        </Select>
      </Field>
      <div className="space-y-4 border-t border-border pt-4">
        {sw("returnsEnabled", "Accept return requests", "Customers can request a return after delivery")}
        {v.returnsEnabled ? (
          <Field label="Return window (days after delivery)" htmlFor="co-rw" error={f.returnWindowDays}>
            <Input id="co-rw" inputMode="numeric" className="w-28" value={v.returnWindowDays} onChange={(e) => setV({ ...v, returnWindowDays: e.target.value })} />
          </Field>
        ) : null}
      </div>
      <div className="space-y-4 border-t border-border pt-4">
        {sw("reviewsEnabled", "Product reviews", "Verified buyers can review delivered products")}
        {v.reviewsEnabled ? sw("reviewsAutoApprove", "Publish reviews automatically", "Otherwise you approve each review first") : null}
      </div>
      <div className="space-y-4 border-t border-border pt-4">
        {sw("orderEmailsToMerchant", "Email me about new orders")}
        {sw("lowStockEmails", "Low-stock alerts")}
      </div>
    </SettingsCard>
  );
}

/* ───────── SEO & social ───────── */

export function SeoSettings({ storeId, initial }: { storeId: string; initial: { title: string; description: string } }) {
  const [v, setV] = useState(initial);
  const act = useAction(updateSettingsAction, { silent: true, success: "SEO saved" });
  const f = act.fieldErrors;
  return (
    <SettingsCard title="Search engine listing" description="Defaults for your homepage. Products and pages have their own SEO fields." onSave={() => act.run(storeId, "seo", v)} pending={act.pending} error={Object.keys(f).length ? null : act.error}>
      <Field label="Homepage title" htmlFor="seo-t" error={f.title} hint={`${v.title.length}/70`}>
        <Input id="seo-t" maxLength={70} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
      </Field>
      <Field label="Meta description" htmlFor="seo-d" error={f.description} hint={`${v.description.length}/170`}>
        <Textarea id="seo-d" maxLength={170} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
      </Field>
    </SettingsCard>
  );
}

export function SocialSettings({ storeId, initial }: { storeId: string; initial: { instagram: string; facebook: string; youtube: string; x: string } }) {
  const [v, setV] = useState(initial);
  const act = useAction(updateSettingsAction, { silent: true, success: "Social links saved" });
  const f = act.fieldErrors;
  const labels = { instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", x: "X (Twitter)" } as const;
  return (
    <SettingsCard title="Social links" description="Shown in your footer. Use full https:// links." onSave={() => act.run(storeId, "social", v)} pending={act.pending} error={Object.keys(f).length ? null : act.error}>
      <div className="grid gap-4 sm:grid-cols-2">
        {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
          <Field key={k} label={labels[k]} htmlFor={`so-${k}`} error={f[k]}>
            <Input id={`so-${k}`} type="url" maxLength={300} placeholder="https://" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </Field>
        ))}
      </div>
    </SettingsCard>
  );
}
