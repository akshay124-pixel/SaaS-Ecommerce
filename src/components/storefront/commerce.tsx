"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2, Minus, Plus, Tag, Trash2, X } from "lucide-react";
import { cn } from "@/lib/ui/cn";
import { formatMoney } from "@/lib/money";
import { INDIAN_STATES } from "@/config/store";
import type { ActionResult } from "@/lib/errors";
import type { CartLine } from "@/server/services/cart.service";
import type { PricingResult } from "@/features/checkout/pricing";
import {
  setCartQtyAction,
  applyCouponAction,
  quoteAction,
  placeOrderAction,
  customerLoginAction,
  customerRegisterAction,
  customerForgotAction,
  customerResetAction,
  customerLogoutAction,
  updateProfileAction,
  changeCustomerPasswordAction,
  saveAddressAction,
  deleteAddressAction,
  cancelOrderAction,
  requestReturnAction,
} from "@/server/actions/storefront";
import { SfImage } from "./primitives";
import { useCartCount } from "./client";

/* ───────────── Small building blocks ───────────── */

export function SfField({ label, error, hint, children, className, htmlFor }: { label: string; error?: string; hint?: string; children: React.ReactNode; className?: string; htmlFor: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-[0.85em] font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-e`} role="alert" className="text-[0.82em] text-sf-sale">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[0.82em] opacity-60">{hint}</p>
      ) : null}
    </div>
  );
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-[var(--sf-radius)] border border-sf-sale/40 bg-sf-sale/8 px-3 py-2 text-[0.9em] text-sf-sale">
      {message}
    </p>
  );
}

function Spinner() {
  return <Loader2 className="size-4 animate-spin" aria-hidden />;
}

function SfPassword({ id, value, onChange, autoComplete, invalid }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; invalid?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} type={show ? "text" : "password"} className="sf-input pr-11" value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} aria-invalid={invalid || undefined} aria-describedby={invalid ? `${id}-e` : undefined} required />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1.5 opacity-60 hover:opacity-100" aria-label={show ? "Hide password" : "Show password"}>
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/** Runs a storefront action with pending + error state. Field errors keyed by input name. */
function useSfAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  function run<T>(fn: () => Promise<ActionResult<T>>, onOk: (data: T) => void) {
    start(async () => {
      const res = await fn();
      if (res.ok) {
        setError(null);
        setFields({});
        onOk(res.data);
      } else {
        setError(res.error.message);
        setFields(res.error.fields ?? {});
      }
    });
  }
  return { pending, error, fields, run, setError };
}

export function SummaryRows({ pricing, showShipping = true }: { pricing: PricingResult; showShipping?: boolean }) {
  return (
    <dl className="space-y-2 text-[0.93em]">
      <div className="flex justify-between">
        <dt className="opacity-70">Subtotal ({pricing.itemCount} item{pricing.itemCount === 1 ? "" : "s"})</dt>
        <dd className="tabular-nums">{formatMoney(pricing.subtotal)}</dd>
      </div>
      {pricing.discount > 0 ? (
        <div className="flex justify-between text-sf-sale">
          <dt>Discount{pricing.coupon?.applied ? ` (${pricing.coupon.code})` : ""}</dt>
          <dd className="tabular-nums">−{formatMoney(pricing.discount)}</dd>
        </div>
      ) : null}
      {showShipping ? (
        <div className="flex justify-between">
          <dt className="opacity-70">Shipping</dt>
          <dd className="tabular-nums">{pricing.shippingFee === 0 ? "Free" : formatMoney(pricing.shippingFee)}</dd>
        </div>
      ) : null}
      {pricing.codFee > 0 ? (
        <div className="flex justify-between">
          <dt className="opacity-70">Cash on delivery fee</dt>
          <dd className="tabular-nums">{formatMoney(pricing.codFee)}</dd>
        </div>
      ) : null}
      <div className="flex justify-between border-t border-sf-border pt-3 text-[1.08em] font-semibold">
        <dt>Total</dt>
        <dd className="tabular-nums">{formatMoney(pricing.total)}</dd>
      </div>
      {pricing.taxIncluded > 0 ? <p className="text-[0.82em] opacity-60">Includes {formatMoney(pricing.taxIncluded)} in taxes</p> : null}
    </dl>
  );
}

/* ───────────── Cart ───────────── */

function QtyStepper({ line, disabled, onChange }: { line: CartLine; disabled: boolean; onChange: (qty: number) => void }) {
  const max = Math.max(1, Math.min(99, line.available));
  return (
    <div className="inline-flex items-center rounded-[var(--sf-radius)] border border-sf-border">
      <button type="button" className="grid size-9 place-items-center disabled:opacity-40" onClick={() => onChange(line.qty - 1)} disabled={disabled || line.qty <= 1} aria-label={`Decrease quantity of ${line.name}`}>
        <Minus className="size-3.5" />
      </button>
      <span className="w-8 text-center tabular-nums" aria-live="polite" aria-label={`Quantity ${line.qty}`}>
        {line.qty}
      </span>
      <button type="button" className="grid size-9 place-items-center disabled:opacity-40" onClick={() => onChange(line.qty + 1)} disabled={disabled || line.qty >= max} aria-label={`Increase quantity of ${line.name}`}>
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}

export function CartView({ lines, pricing, couponCode, hasIssues, base, style, checkoutHref }: { lines: CartLine[]; pricing: PricingResult; couponCode: string | null; hasIssues: boolean; base: string; style: string; checkoutHref: string }) {
  const router = useRouter();
  const setCount = useCartCount((s) => s.set);
  const [pending, start] = useTransition();
  const [busyLine, setBusyLine] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [couponError, setCouponError] = useState<string | null>(null);
  const couponId = useId();

  const update = (variantId: string, qty: number) => {
    setBusyLine(variantId);
    start(async () => {
      const res = await setCartQtyAction(variantId, qty);
      if (!res.ok) toast.error(res.error.message);
      else setCount(lines.reduce((a, l) => a + (l.variantId === variantId ? qty : l.qty), 0));
      router.refresh();
      setBusyLine(null);
    });
  };

  const coupon = (value: string | null) =>
    start(async () => {
      const res = await applyCouponAction(value);
      if (res.ok) {
        setCouponError(null);
        setCode("");
        if (value) toast.success("Coupon applied");
      } else setCouponError(res.error.message);
      router.refresh();
    });

  return (
    <div className="grid gap-10 @4xl:grid-cols-[1fr_360px]">
      <ul className="divide-y divide-sf-border border-y border-sf-border" aria-label="Items in your cart">
        {lines.map((l) => (
          <li key={l.variantId} className={cn("flex gap-4 py-5", busyLine === l.variantId && "opacity-60")}>
            <Link href={`${base}/products/${l.slug}`} className="block w-20 shrink-0 @md:w-24" tabIndex={-1} aria-hidden>
              <SfImage src={l.image} alt="" className="aspect-square rounded-[calc(var(--sf-radius)*0.6)]" sizes="96px" />
            </Link>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {l.slug ? (
                    <Link href={`${base}/products/${l.slug}`} className="font-medium hover:underline">
                      {l.name}
                    </Link>
                  ) : (
                    <span className="font-medium">{l.name}</span>
                  )}
                  {l.variantTitle ? <p className="text-[0.85em] opacity-65">{l.variantTitle}</p> : null}
                  <p className="text-[0.85em] tabular-nums opacity-65">{formatMoney(l.unitPrice)} each</p>
                </div>
                <p className="shrink-0 font-medium tabular-nums">{formatMoney(l.lineTotal)}</p>
              </div>
              {l.issue ? (
                <p role="alert" className="text-[0.85em] font-medium text-sf-sale">
                  {l.issue}
                  {l.available > 0 && l.qty > l.available ? (
                    <button type="button" className="ml-2 underline" onClick={() => update(l.variantId, l.available)} disabled={pending}>
                      Set to {l.available}
                    </button>
                  ) : null}
                </p>
              ) : null}
              <div className="mt-auto flex items-center justify-between gap-3">
                {l.issue && l.available <= 0 ? <span /> : <QtyStepper line={l} disabled={pending} onChange={(q) => update(l.variantId, q)} />}
                <button type="button" onClick={() => update(l.variantId, 0)} disabled={pending} className="inline-flex items-center gap-1.5 text-[0.85em] opacity-70 hover:opacity-100">
                  <Trash2 className="size-3.5" aria-hidden /> Remove
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <aside className="h-fit space-y-5 rounded-[var(--sf-radius)] border border-sf-border bg-sf-surface p-5 @4xl:sticky @4xl:top-24" aria-label="Order summary">
        <h2 className="font-sf-heading text-[1.2em]">Order summary</h2>
        <div>
          {couponCode && pricing.coupon?.applied ? (
            <div className="flex items-center justify-between rounded-[var(--sf-radius)] border border-dashed border-sf-border px-3 py-2 text-[0.9em]">
              <span className="inline-flex items-center gap-2 font-medium">
                <Tag className="size-4" aria-hidden /> {couponCode}
              </span>
              <button type="button" onClick={() => coupon(null)} disabled={pending} className="rounded p-1 opacity-70 hover:opacity-100" aria-label={`Remove coupon ${couponCode}`}>
                <X className="size-4" />
              </button>
            </div>
          ) : (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.trim().length >= 2) coupon(code.trim());
              }}
            >
              <label htmlFor={couponId} className="sr-only">
                Coupon code
              </label>
              <input id={couponId} className="sf-input !h-10 uppercase" placeholder="Coupon code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={30} aria-invalid={!!couponError || undefined} aria-describedby={couponError ? `${couponId}-e` : undefined} />
              <button type="submit" className="sf-btn sf-btn-secondary !min-h-10" disabled={pending || code.trim().length < 2}>
                Apply
              </button>
            </form>
          )}
          {couponError || (pricing.coupon && !pricing.coupon.applied && pricing.coupon.error) ? (
            <p id={`${couponId}-e`} role="alert" className="mt-1.5 text-[0.82em] text-sf-sale">
              {couponError ?? pricing.coupon?.error}
            </p>
          ) : null}
        </div>
        <SummaryRows pricing={pricing} showShipping={false} />
        <p className="text-[0.82em] opacity-60">Shipping and cash-on-delivery charges are calculated at checkout.</p>
        {hasIssues ? <p className="text-[0.85em] text-sf-sale">Please resolve the highlighted items before checking out.</p> : null}
        {hasIssues || pricing.itemCount === 0 ? (
          <button type="button" className="sf-btn sf-btn-primary w-full" data-style={style} disabled>
            Checkout
          </button>
        ) : (
          <Link href={checkoutHref} className="sf-btn sf-btn-primary w-full" data-style={style}>
            Checkout
          </Link>
        )}
        <Link href={`${base}/shop`} className="block text-center text-[0.9em] underline-offset-4 hover:underline">
          Continue shopping
        </Link>
      </aside>
    </div>
  );
}

/* ───────────── Checkout ───────────── */

export type SavedAddress = { id: string; name: string; phone: string; line1: string; line2: string; landmark: string; city: string; state: string; pincode: string; isDefault: boolean };
type AddressForm = Omit<SavedAddress, "id" | "isDefault">;
const EMPTY_ADDRESS: AddressForm = { name: "", phone: "", line1: "", line2: "", landmark: "", city: "", state: "", pincode: "" };

function AddressFields({ value, onChange, errors, prefix }: { value: AddressForm; onChange: (v: AddressForm) => void; errors: Record<string, string>; prefix: string }) {
  const set = (k: keyof AddressForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange({ ...value, [k]: e.target.value });
  const err = (k: string) => errors[`${prefix}${k}`];
  const input = (k: keyof AddressForm, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, className?: string) => (
    <SfField label={label} htmlFor={`addr-${k}`} error={err(k)} className={className}>
      <input id={`addr-${k}`} className="sf-input" value={value[k]} onChange={set(k)} aria-invalid={!!err(k) || undefined} aria-describedby={err(k) ? `addr-${k}-e` : undefined} {...props} />
    </SfField>
  );
  return (
    <div className="grid gap-4 @lg:grid-cols-2">
      {input("name", "Full name", { autoComplete: "name", required: true, maxLength: 100 })}
      {input("phone", "Mobile number", { autoComplete: "tel", inputMode: "tel", required: true, maxLength: 16 })}
      {input("line1", "House no., building, street", { autoComplete: "address-line1", required: true, maxLength: 200 }, "@lg:col-span-2")}
      {input("line2", "Area, locality (optional)", { autoComplete: "address-line2", maxLength: 200 }, "@lg:col-span-2")}
      {input("landmark", "Landmark (optional)", { maxLength: 120 })}
      {input("city", "City", { autoComplete: "address-level2", required: true, maxLength: 80 })}
      <SfField label="State" htmlFor="addr-state" error={err("state")}>
        <select id="addr-state" className="sf-input" value={value.state} onChange={set("state")} autoComplete="address-level1" required aria-invalid={!!err("state") || undefined}>
          <option value="">Choose a state</option>
          {INDIAN_STATES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </SfField>
      {input("pincode", "PIN code", { autoComplete: "postal-code", inputMode: "numeric", pattern: "[0-9]{6}", required: true, maxLength: 6 })}
    </div>
  );
}

function newIdempotencyKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
}

export function CheckoutForm({
  base,
  style,
  lines,
  initialPricing,
  defaultEmail,
  signedIn,
  addresses,
  allowNotes,
}: {
  base: string;
  style: string;
  lines: CartLine[];
  initialPricing: PricingResult;
  defaultEmail: string;
  signedIn: boolean;
  addresses: SavedAddress[];
  allowNotes: boolean;
}) {
  const router = useRouter();
  const setCount = useCartCount((s) => s.set);
  const def = addresses.find((a) => a.isDefault) ?? addresses[0];
  const [selected, setSelected] = useState<string | "new">(def ? def.id : "new");
  const [address, setAddress] = useState<AddressForm>(def ? { name: def.name, phone: def.phone, line1: def.line1, line2: def.line2, landmark: def.landmark, city: def.city, state: def.state, pincode: def.pincode } : EMPTY_ADDRESS);
  const [email, setEmail] = useState(defaultEmail);
  const [note, setNote] = useState("");
  const [saveAddr, setSaveAddr] = useState(true);
  const [pricing, setPricing] = useState(initialPricing);
  const [quoting, setQuoting] = useState(false);
  const [key] = useState(newIdempotencyKey);
  const { pending, error, fields, run } = useSfAction();
  const lastQuote = useRef("");

  // Re-price whenever the destination (state + PIN) changes: shipping zone, serviceability, COD.
  useEffect(() => {
    const valid = address.state && /^[1-9]\d{5}$/.test(address.pincode);
    const sig = valid ? `${address.state}|${address.pincode}` : "";
    if (sig === lastQuote.current) return;
    lastQuote.current = sig;
    let cancelled = false;
    const t = setTimeout(async () => {
      setQuoting(true);
      const res = await quoteAction(valid ? { state: address.state, pincode: address.pincode } : null);
      if (!cancelled && res.ok) setPricing(res.data.pricing);
      if (!cancelled) setQuoting(false);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [address.state, address.pincode]);

  const pick = (id: string | "new") => {
    setSelected(id);
    const a = addresses.find((x) => x.id === id);
    setAddress(a ? { name: a.name, phone: a.phone, line1: a.line1, line2: a.line2, landmark: a.landmark, city: a.city, state: a.state, pincode: a.pincode } : EMPTY_ADDRESS);
  };

  const destinationKnown = Boolean(address.state && /^[1-9]\d{5}$/.test(address.pincode));
  const blocked = destinationKnown && (!pricing.serviceable || !pricing.cod.available);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(
      () => placeOrderAction({ email, address: { ...address, country: "IN" }, note, paymentMethod: "COD", idempotencyKey: key, expectedTotal: pricing.total, saveAddress: signedIn && selected === "new" && saveAddr }),
      (order) => {
        setCount(0);
        router.replace(order.accessToken ? `${base}/order/${order.orderId}?t=${encodeURIComponent(order.accessToken)}&placed=1` : `${base}/order/${order.orderId}?placed=1`);
      },
    );
  };

  // A price conflict means the cart changed under us: refresh the quote so the customer can review.
  useEffect(() => {
    if (!error || !/changed/i.test(error)) return;
    let cancelled = false;
    quoteAction(destinationKnown ? { state: address.state, pincode: address.pincode } : null).then((res) => {
      if (!cancelled && res.ok) setPricing(res.data.pricing);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const addrErrors: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) if (k.startsWith("address.")) addrErrors[k] = v;

  return (
    <form onSubmit={submit} noValidate className="grid gap-10 @4xl:grid-cols-[1fr_380px]">
      <div className="space-y-10">
        <section aria-labelledby="co-contact" className="space-y-4">
          <h2 id="co-contact" className="font-sf-heading text-[1.25em]">
            Contact
          </h2>
          <SfField label="Email" htmlFor="co-email" error={fields.email} hint="Order updates are sent to this address.">
            <input id="co-email" type="email" className="sf-input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required readOnly={signedIn} aria-invalid={!!fields.email || undefined} />
          </SfField>
        </section>

        <section aria-labelledby="co-ship" className="space-y-4">
          <h2 id="co-ship" className="font-sf-heading text-[1.25em]">
            Delivery address
          </h2>
          {addresses.length ? (
            <fieldset className="space-y-2">
              <legend className="sr-only">Saved addresses</legend>
              {addresses.map((a) => (
                <label key={a.id} className={cn("flex cursor-pointer gap-3 rounded-[var(--sf-radius)] border p-3 text-[0.9em]", selected === a.id ? "border-sf-primary" : "border-sf-border")}>
                  <input type="radio" name="saved-address" checked={selected === a.id} onChange={() => pick(a.id)} className="mt-1 accent-[var(--sf-primary)]" />
                  <span>
                    <span className="font-medium">{a.name}</span> · {a.phone}
                    <span className="block opacity-70">{[a.line1, a.line2, a.landmark, a.city, a.state, a.pincode].filter(Boolean).join(", ")}</span>
                  </span>
                </label>
              ))}
              <label className={cn("flex cursor-pointer items-center gap-3 rounded-[var(--sf-radius)] border p-3 text-[0.9em]", selected === "new" ? "border-sf-primary" : "border-sf-border")}>
                <input type="radio" name="saved-address" checked={selected === "new"} onChange={() => pick("new")} className="accent-[var(--sf-primary)]" />
                Use a new address
              </label>
            </fieldset>
          ) : null}
          {selected === "new" || !addresses.length ? <AddressFields value={address} onChange={setAddress} errors={addrErrors} prefix="address." /> : null}
          {signedIn && selected === "new" ? (
            <label className="flex items-center gap-2 text-[0.9em]">
              <input type="checkbox" checked={saveAddr} onChange={(e) => setSaveAddr(e.target.checked)} className="accent-[var(--sf-primary)]" /> Save this address to my account
            </label>
          ) : null}
          {destinationKnown && !pricing.serviceable ? <FormError message="Sorry, we don't deliver to this PIN code yet." /> : null}
        </section>

        <section aria-labelledby="co-pay" className="space-y-3">
          <h2 id="co-pay" className="font-sf-heading text-[1.25em]">
            Payment
          </h2>
          <div className="flex items-start gap-3 rounded-[var(--sf-radius)] border border-sf-primary p-4">
            <input type="radio" checked readOnly className="mt-1 accent-[var(--sf-primary)]" aria-label="Cash on delivery" />
            <div className="text-[0.92em]">
              <p className="font-medium">Cash on delivery</p>
              <p className="opacity-70">Pay in cash when your order arrives.{pricing.codFee > 0 ? ` A ${formatMoney(pricing.codFee)} COD fee applies.` : ""}</p>
            </div>
          </div>
          {destinationKnown && pricing.serviceable && !pricing.cod.available ? <FormError message={pricing.cod.reason ?? "Cash on delivery is not available for this order."} /> : null}
        </section>

        {allowNotes ? (
          <section className="space-y-2">
            <SfField label="Order note (optional)" htmlFor="co-note" error={fields.note}>
              <textarea id="co-note" className="sf-input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Delivery instructions or anything we should know" />
            </SfField>
          </section>
        ) : null}
      </div>

      <aside className="h-fit space-y-5 rounded-[var(--sf-radius)] border border-sf-border bg-sf-surface p-5 @4xl:sticky @4xl:top-24" aria-label="Order summary">
        <h2 className="font-sf-heading text-[1.2em]">Your order</h2>
        <ul className="space-y-3">
          {lines.map((l) => (
            <li key={l.variantId} className="flex items-center gap-3 text-[0.9em]">
              <div className="relative w-14 shrink-0">
                <SfImage src={l.image} alt="" className="aspect-square rounded-[calc(var(--sf-radius)*0.5)]" sizes="56px" />
                <span className="absolute -top-1.5 -right-1.5 grid min-w-5 place-items-center rounded-full bg-sf-text px-1 text-[0.72em] leading-5 font-semibold text-sf-bg">{l.qty}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{l.name}</p>
                {l.variantTitle ? <p className="text-[0.88em] opacity-65">{l.variantTitle}</p> : null}
              </div>
              <span className="tabular-nums">{formatMoney(l.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <div className={cn("transition-opacity", quoting && "opacity-50")} aria-busy={quoting || undefined}>
          {destinationKnown ? <SummaryRows pricing={pricing} /> : <SummaryRows pricing={{ ...pricing, total: pricing.total - pricing.shippingFee - pricing.codFee, shippingFee: 0, codFee: 0 }} showShipping={false} />}
          {!destinationKnown ? <p className="mt-2 text-[0.82em] opacity-60">Enter your state and PIN code to see shipping.</p> : null}
        </div>
        <FormError message={error} />
        <button type="submit" className="sf-btn sf-btn-primary w-full" data-style={style} disabled={pending || quoting || blocked || !destinationKnown}>
          {pending ? <Spinner /> : null}
          Place order · {formatMoney(pricing.total)}
        </button>
        <p className="text-center text-[0.8em] opacity-60">By placing this order you agree to the store&apos;s policies.</p>
      </aside>
    </form>
  );
}

/* ───────────── Order self-service ───────────── */

export function OrderActions({ orderId, accessToken, canCancel, canReturn, style }: { orderId: string; accessToken: string | null; canCancel: boolean; canReturn: boolean; style: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"cancel" | "return" | null>(null);
  const [reason, setReason] = useState("");
  const { pending, error, run } = useSfAction();
  if (!canCancel && !canReturn) return null;
  if (!mode)
    return (
      <div className="flex flex-wrap gap-3">
        {canCancel ? (
          <button type="button" className="sf-btn sf-btn-secondary" onClick={() => setMode("cancel")}>
            Cancel order
          </button>
        ) : null}
        {canReturn ? (
          <button type="button" className="sf-btn sf-btn-secondary" onClick={() => setMode("return")}>
            Request a return
          </button>
        ) : null}
      </div>
    );
  const isCancel = mode === "cancel";
  return (
    <form
      className="space-y-3 rounded-[var(--sf-radius)] border border-sf-border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => (isCancel ? cancelOrderAction(orderId, accessToken, reason) : requestReturnAction(orderId, accessToken, reason)),
          () => {
            toast.success(isCancel ? "Your order has been cancelled" : "Return requested. The store will review it shortly.");
            setMode(null);
            router.refresh();
          },
        );
      }}
    >
      <SfField label={isCancel ? "Why are you cancelling? (optional)" : "Why are you returning this order?"} htmlFor="order-reason">
        <textarea id="order-reason" className="sf-input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={isCancel ? 300 : 500} required={!isCancel} minLength={isCancel ? 0 : 5} />
      </SfField>
      <FormError message={error} />
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="sf-btn sf-btn-primary" data-style={style} disabled={pending}>
          {pending ? <Spinner /> : null}
          {isCancel ? "Confirm cancellation" : "Submit return request"}
        </button>
        <button type="button" className="sf-btn sf-btn-secondary" onClick={() => setMode(null)} disabled={pending}>
          Keep order
        </button>
      </div>
    </form>
  );
}

/* ───────────── Customer accounts ───────────── */

export function CustomerAuthForm({ kind, base, next, style }: { kind: "login" | "register"; base: string; next: string; style: string }) {
  const router = useRouter();
  const [v, setV] = useState({ name: "", email: "", password: "" });
  const [notice, setNotice] = useState<string | null>(null);
  const { pending, error, fields, run } = useSfAction();
  const done = () => {
    router.replace(next);
    router.refresh();
  };
  if (notice)
    return (
      <p role="status" className="rounded-[var(--sf-radius)] border border-sf-border p-4">
        {notice}
      </p>
    );
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (kind === "login") run(() => customerLoginAction({ email: v.email, password: v.password }), done);
        else
          run(
            () => customerRegisterAction(v),
            (r) => (r.signedIn ? done() : setNotice("We found earlier orders under this email. We've sent you a link to set your password and finish creating your account.")),
          );
      }}
    >
      <FormError message={Object.keys(fields).length ? null : error} />
      {kind === "register" ? (
        <SfField label="Name" htmlFor="c-name" error={fields.name}>
          <input id="c-name" className="sf-input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoComplete="name" required maxLength={100} aria-invalid={!!fields.name || undefined} />
        </SfField>
      ) : null}
      <SfField label="Email" htmlFor="c-email" error={fields.email}>
        <input id="c-email" type="email" className="sf-input" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} autoComplete="email" required aria-invalid={!!fields.email || undefined} />
      </SfField>
      <SfField label="Password" htmlFor="c-password" error={fields.password} hint={kind === "register" ? "At least 8 characters, with a letter and a number." : undefined}>
        <SfPassword id="c-password" value={v.password} onChange={(p) => setV({ ...v, password: p })} autoComplete={kind === "login" ? "current-password" : "new-password"} invalid={!!fields.password} />
      </SfField>
      {kind === "login" ? (
        <p className="text-right text-[0.88em]">
          <Link href={`${base}/account/forgot`} className="underline-offset-4 hover:underline">
            Forgot your password?
          </Link>
        </p>
      ) : null}
      <button type="submit" className="sf-btn sf-btn-primary w-full" data-style={style} disabled={pending}>
        {pending ? <Spinner /> : null}
        {kind === "login" ? "Sign in" : "Create account"}
      </button>
    </form>
  );
}

export function CustomerForgotForm({ style }: { style: string }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const { pending, error, fields, run } = useSfAction();
  if (sent)
    return (
      <p role="status" className="rounded-[var(--sf-radius)] border border-sf-border p-4">
        If an account exists for that email, we&apos;ve sent a link to reset your password. It expires in one hour.
      </p>
    );
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => customerForgotAction({ email }), () => setSent(true));
      }}
    >
      <SfField label="Email" htmlFor="f-email" error={fields.email ?? (Object.keys(fields).length ? undefined : (error ?? undefined))}>
        <input id="f-email" type="email" className="sf-input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
      </SfField>
      <button type="submit" className="sf-btn sf-btn-primary w-full" data-style={style} disabled={pending}>
        {pending ? <Spinner /> : null}
        Send reset link
      </button>
    </form>
  );
}

export function CustomerResetForm({ token, base, style }: { token: string; base: string; style: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const { pending, error, fields, run } = useSfAction();
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => customerResetAction({ token, password }),
          () => {
            toast.success("Password updated. Please sign in.");
            router.replace(`${base}/account/login`);
          },
        );
      }}
    >
      <FormError message={fields.password ? null : error} />
      <SfField label="New password" htmlFor="r-password" error={fields.password} hint="At least 8 characters, with a letter and a number.">
        <SfPassword id="r-password" value={password} onChange={setPassword} autoComplete="new-password" invalid={!!fields.password} />
      </SfField>
      <button type="submit" className="sf-btn sf-btn-primary w-full" data-style={style} disabled={pending}>
        {pending ? <Spinner /> : null}
        Set new password
      </button>
    </form>
  );
}

export function SignOutButton({ base, className }: { base: string; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={className}
      disabled={pending}
      onClick={() =>
        start(async () => {
          await customerLogoutAction();
          router.replace(base || "/");
          router.refresh();
        })
      }
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}

export function ProfileForm({ initial, style }: { initial: { name: string; phone: string; acceptsMarketing: boolean }; style: string }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const { pending, error, fields, run } = useSfAction();
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => updateProfileAction(v),
          () => {
            toast.success("Profile saved");
            router.refresh();
          },
        );
      }}
    >
      <FormError message={Object.keys(fields).length ? null : error} />
      <div className="grid gap-4 @lg:grid-cols-2">
        <SfField label="Name" htmlFor="p-name" error={fields.name}>
          <input id="p-name" className="sf-input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoComplete="name" maxLength={100} />
        </SfField>
        <SfField label="Mobile number" htmlFor="p-phone" error={fields.phone}>
          <input id="p-phone" className="sf-input" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} autoComplete="tel" inputMode="tel" maxLength={16} />
        </SfField>
      </div>
      <label className="flex items-center gap-2 text-[0.9em]">
        <input type="checkbox" checked={v.acceptsMarketing} onChange={(e) => setV({ ...v, acceptsMarketing: e.target.checked })} className="accent-[var(--sf-primary)]" /> Email me about new arrivals and offers
      </label>
      <button type="submit" className="sf-btn sf-btn-primary" data-style={style} disabled={pending}>
        {pending ? <Spinner /> : null}
        Save profile
      </button>
    </form>
  );
}

export function PasswordForm({ style }: { style: string }) {
  const [v, setV] = useState({ current: "", next: "" });
  const { pending, error, fields, run } = useSfAction();
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => changeCustomerPasswordAction(v.current, v.next),
          () => {
            toast.success("Password changed. Other devices have been signed out.");
            setV({ current: "", next: "" });
          },
        );
      }}
    >
      <FormError message={Object.keys(fields).length ? null : error} />
      <div className="grid gap-4 @lg:grid-cols-2">
        <SfField label="Current password" htmlFor="pw-current" error={fields.current}>
          <SfPassword id="pw-current" value={v.current} onChange={(x) => setV({ ...v, current: x })} autoComplete="current-password" invalid={!!fields.current} />
        </SfField>
        <SfField label="New password" htmlFor="pw-next" error={fields.next} hint="At least 8 characters, with a letter and a number.">
          <SfPassword id="pw-next" value={v.next} onChange={(x) => setV({ ...v, next: x })} autoComplete="new-password" invalid={!!fields.next} />
        </SfField>
      </div>
      <button type="submit" className="sf-btn sf-btn-primary" data-style={style} disabled={pending || !v.current || !v.next}>
        {pending ? <Spinner /> : null}
        Change password
      </button>
    </form>
  );
}

export function AddressBook({ addresses, style }: { addresses: SavedAddress[]; style: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState<SavedAddress | "new" | null>(null);
  const [form, setForm] = useState<AddressForm>(EMPTY_ADDRESS);
  const [isDefault, setIsDefault] = useState(false);
  const { pending, error, fields, run } = useSfAction();
  const [removing, startRemove] = useTransition();

  const open = (a: SavedAddress | "new") => {
    setEditing(a);
    setForm(a === "new" ? EMPTY_ADDRESS : { name: a.name, phone: a.phone, line1: a.line1, line2: a.line2, landmark: a.landmark, city: a.city, state: a.state, pincode: a.pincode });
    setIsDefault(a === "new" ? addresses.length === 0 : a.isDefault);
  };

  if (editing)
    return (
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => saveAddressAction(editing === "new" ? null : editing.id, { ...form, country: "IN", isDefault }),
            () => {
              toast.success("Address saved");
              setEditing(null);
              router.refresh();
            },
          );
        }}
      >
        <h3 className="font-medium">{editing === "new" ? "Add a new address" : "Edit address"}</h3>
        <FormError message={Object.keys(fields).length ? null : error} />
        <AddressFields value={form} onChange={setForm} errors={fields} prefix="" />
        <label className="flex items-center gap-2 text-[0.9em]">
          <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} className="accent-[var(--sf-primary)]" /> Use as my default address
        </label>
        <div className="flex gap-3">
          <button type="submit" className="sf-btn sf-btn-primary" data-style={style} disabled={pending}>
            {pending ? <Spinner /> : null}
            Save address
          </button>
          <button type="button" className="sf-btn sf-btn-secondary" onClick={() => setEditing(null)} disabled={pending}>
            Cancel
          </button>
        </div>
      </form>
    );

  return (
    <div className="space-y-4">
      {addresses.length ? (
        <ul className="grid gap-3 @lg:grid-cols-2">
          {addresses.map((a) => (
            <li key={a.id} className="flex flex-col gap-2 rounded-[var(--sf-radius)] border border-sf-border p-4 text-[0.92em]">
              <p className="font-medium">
                {a.name} {a.isDefault ? <span className="ml-1 rounded-full bg-sf-primary/12 px-2 py-0.5 text-[0.78em] font-semibold text-sf-primary">Default</span> : null}
              </p>
              <p className="opacity-75">{[a.line1, a.line2, a.landmark, a.city, a.state, a.pincode].filter(Boolean).join(", ")}</p>
              <p className="opacity-75">{a.phone}</p>
              <div className="mt-auto flex gap-4 pt-1 text-[0.9em]">
                <button type="button" className="underline-offset-4 hover:underline" onClick={() => open(a)}>
                  Edit
                </button>
                <button
                  type="button"
                  className="text-sf-sale underline-offset-4 hover:underline"
                  disabled={removing}
                  onClick={() => {
                    if (!window.confirm("Remove this address?")) return;
                    startRemove(async () => {
                      const res = await deleteAddressAction(a.id);
                      if (res.ok) router.refresh();
                      else toast.error(res.error.message);
                    });
                  }}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="opacity-70">You haven&apos;t saved any addresses yet.</p>
      )}
      {addresses.length < 10 ? (
        <button type="button" className="sf-btn sf-btn-secondary" onClick={() => open("new")}>
          Add address
        </button>
      ) : null}
    </div>
  );
}
