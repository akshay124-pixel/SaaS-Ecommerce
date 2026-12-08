import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/ui/cn";
import { SfImage } from "./primitives";
import { OrderActions } from "./commerce";
import type { CustomerOrderView } from "./order-view";

const STEPS = ["PLACED", "CONFIRMED", "SHIPPED", "DELIVERED"] as const;
const STEP_LABEL: Record<(typeof STEPS)[number], string> = { PLACED: "Placed", CONFIRMED: "Confirmed", SHIPPED: "Shipped", DELIVERED: "Delivered" };
const RANK: Record<string, number> = { PLACED: 0, CONFIRMED: 1, PROCESSING: 1, PACKED: 1, SHIPPED: 2, OUT_FOR_DELIVERY: 2, DELIVERED: 3, RETURN_REQUESTED: 3, RETURN_APPROVED: 3, RETURN_REJECTED: 3, RETURNED: 3 };

function fmtDate(iso: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

/** Customer-facing order detail (shared by the guest order page and the account area). */
export function OrderDetail({ view, base, style, accessToken }: { view: CustomerOrderView; base: string; style: string; accessToken: string | null }) {
  const rank = RANK[view.status];
  const terminal = view.status === "CANCELLED" || view.status === "RTO";
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[0.85em] opacity-65">Placed {fmtDate(view.placedAt)}</p>
          <h1 className="font-sf-heading text-[1.9em] leading-tight">Order #{view.number}</h1>
        </div>
        <div className="flex flex-wrap gap-2 text-[0.85em]">
          <span className={cn("rounded-full px-3 py-1 font-medium", terminal ? "bg-sf-sale/12 text-sf-sale" : "bg-sf-primary/12 text-sf-primary")}>{view.statusLabel}</span>
          <span className="rounded-full border border-sf-border px-3 py-1">{view.paymentLabel}</span>
        </div>
      </header>

      {!terminal && rank !== undefined ? (
        <ol className="grid grid-cols-4 gap-2" aria-label="Order progress">
          {STEPS.map((s, i) => (
            <li key={s} className="space-y-2" aria-current={i === rank ? "step" : undefined}>
              <div className={cn("h-1.5 rounded-full", i <= rank ? "bg-sf-primary" : "bg-sf-border")} />
              <p className={cn("text-[0.82em]", i <= rank ? "font-medium" : "opacity-55")}>{STEP_LABEL[s]}</p>
            </li>
          ))}
        </ol>
      ) : null}

      {view.status === "CANCELLED" ? <p className="rounded-[var(--sf-radius)] border border-sf-border p-4">This order was cancelled{view.cancelReason ? `: ${view.cancelReason}` : "."}</p> : null}
      {view.returnRequest ? (
        <p className="rounded-[var(--sf-radius)] border border-sf-border p-4">
          Return request: <strong className="font-medium">{view.returnRequest.status.toLowerCase()}</strong>
          {view.returnRequest.merchantNote ? ` — ${view.returnRequest.merchantNote}` : ""}
        </p>
      ) : null}
      {view.tracking ? (
        <div className="rounded-[var(--sf-radius)] border border-sf-border p-4 text-[0.92em]">
          <p className="font-medium">Shipment</p>
          <p className="opacity-75">
            {view.tracking.carrier}
            {view.tracking.number ? ` · Tracking number ${view.tracking.number}` : ""}
          </p>
          {view.tracking.url ? (
            <a href={view.tracking.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block underline">
              Track shipment
            </a>
          ) : null}
        </div>
      ) : null}

      <section aria-labelledby="od-items">
        <h2 id="od-items" className="mb-3 font-sf-heading text-[1.2em]">
          Items
        </h2>
        <ul className="divide-y divide-sf-border border-y border-sf-border">
          {view.items.map((i, idx) => (
            <li key={idx} className="flex items-center gap-4 py-4">
              <SfImage src={i.image} alt="" className="aspect-square w-16 shrink-0 rounded-[calc(var(--sf-radius)*0.5)]" sizes="64px" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{i.name}</p>
                <p className="text-[0.85em] opacity-65">
                  {i.variantTitle ? `${i.variantTitle} · ` : ""}
                  {i.qty} × {formatMoney(i.unitPrice)}
                </p>
              </div>
              <span className="tabular-nums">{formatMoney(i.lineTotal)}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-8 @2xl:grid-cols-2">
        <section aria-labelledby="od-ship">
          <h2 id="od-ship" className="mb-2 font-sf-heading text-[1.2em]">
            Delivery address
          </h2>
          <p className="font-medium">{view.address.name}</p>
          <p className="opacity-75">{view.address.lines}</p>
          <p className="opacity-75">{view.address.phone}</p>
        </section>
        <section aria-labelledby="od-sum">
          <h2 id="od-sum" className="mb-2 font-sf-heading text-[1.2em]">
            Summary
          </h2>
          <dl className="space-y-1.5 text-[0.93em]">
            <div className="flex justify-between">
              <dt className="opacity-70">Subtotal</dt>
              <dd className="tabular-nums">{formatMoney(view.subtotal)}</dd>
            </div>
            {view.discount > 0 ? (
              <div className="flex justify-between text-sf-sale">
                <dt>Discount{view.couponCode ? ` (${view.couponCode})` : ""}</dt>
                <dd className="tabular-nums">−{formatMoney(view.discount)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between">
              <dt className="opacity-70">Shipping</dt>
              <dd className="tabular-nums">{view.shippingFee ? formatMoney(view.shippingFee) : "Free"}</dd>
            </div>
            {view.codFee ? (
              <div className="flex justify-between">
                <dt className="opacity-70">COD fee</dt>
                <dd className="tabular-nums">{formatMoney(view.codFee)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-sf-border pt-2 font-semibold">
              <dt>Total (cash on delivery)</dt>
              <dd className="tabular-nums">{formatMoney(view.total)}</dd>
            </div>
          </dl>
        </section>
      </div>

      {view.timeline.length > 1 ? (
        <section aria-labelledby="od-hist">
          <h2 id="od-hist" className="mb-2 font-sf-heading text-[1.2em]">
            History
          </h2>
          <ol className="space-y-1.5 text-[0.9em]">
            {view.timeline.map((t, i) => (
              <li key={i} className="flex justify-between gap-4">
                <span>{t.label}</span>
                <time dateTime={t.at} className="opacity-65">
                  {fmtDate(t.at)}
                </time>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <OrderActions orderId={view.id} accessToken={accessToken} canCancel={view.canCancel} canReturn={view.canReturn} style={style} />

      <p className="text-[0.9em]">
        <Link href={`${base}/shop`} className="underline-offset-4 hover:underline">
          Continue shopping
        </Link>
      </p>
    </div>
  );
}
