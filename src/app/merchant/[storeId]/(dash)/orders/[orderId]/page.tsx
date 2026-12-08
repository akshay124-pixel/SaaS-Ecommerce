import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, FileText, Package } from "lucide-react";
import { AppError } from "@/lib/errors";
import { formatMoney } from "@/lib/money";
import { getOrderDetail } from "@/server/services/order.service";
import { getStore } from "@/server/services/store.service";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { OrderStatusBadge, PaymentStatusBadge, fmtDateTime } from "@/components/merchant/status";
import { Button } from "@/components/ui/button";
import { OrderActions, OrderNoteForm } from "@/components/merchant/order-actions";
import { ORDER_STATUS_LABEL } from "@/features/orders/state";
import type { OrderStatus } from "@/models/commerce";
import { pageCtx } from "../../../../_lib";

export const metadata: Metadata = { title: "Order" };

export default async function OrderDetailPage({ params }: { params: Promise<{ storeId: string; orderId: string }> }) {
  const { storeId, orderId } = await params;
  const ctx = await pageCtx(storeId, "orders.view", `/orders/${orderId}`);
  const [detail, store] = await Promise.all([
    getOrderDetail(ctx, orderId).catch((e) => {
      if (e instanceof AppError && (e.code === "NOT_FOUND" || e.code === "VALIDATION" || e.code === "BAD_REQUEST")) notFound();
      throw e;
    }),
    getStore(ctx),
  ]);
  const { order: o, events, payments, returnRequest: ret, customer } = detail;
  const tz = store.timezone;
  const a = o.shippingAddress ?? {};
  const base = `/merchant/${storeId}`;
  const canEdit = ctx.permissions.has("orders.edit");
  const timeline = [
    { at: o.placedAt, title: "Order placed", note: o.customerNote ? `Customer note: ${o.customerNote}` : "" },
    ...events.filter((e) => e.type !== "placed").map((e) => ({ at: e.createdAt, title: e.type === "status" ? ORDER_STATUS_LABEL[e.toStatus as OrderStatus] ?? e.toStatus ?? "Status changed" : e.type === "payment" ? "Payment" : e.type === "inventory" ? "Inventory" : e.type, note: e.note ?? "", by: e.actorType })),
    ...(o.adminNotes ?? []).map((n: { body?: string | null; createdAt?: Date | null }) => ({ at: n.createdAt, title: "Note", note: n.body ?? "", by: "MERCHANT" })),
  ].sort((x, y) => new Date(x.at ?? 0).getTime() - new Date(y.at ?? 0).getTime());

  return (
    <div className="space-y-6">
      <div>
        <Link href={`${base}/orders`} className="mb-1 inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
          <ArrowLeft className="size-4" /> Orders
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-2xl font-semibold tracking-tight">Order #{o.number}</h1>
          <OrderStatusBadge status={o.status} />
          <PaymentStatusBadge status={o.paymentStatus} />
          <span className="ml-auto flex gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={`${base}/print/${orderId}?doc=invoice`} target="_blank" rel="noopener">
                <FileText /> Invoice
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={`${base}/print/${orderId}?doc=slip`} target="_blank" rel="noopener">
                <Package /> Packing slip
              </a>
            </Button>
          </span>
        </div>
        <p className="mt-1 text-sm text-fg-muted">
          Placed {fmtDateTime(o.placedAt, tz)} · Cash on delivery · {formatMoney(o.total)}
        </p>
      </div>

      {o.status === "RETURN_REQUESTED" && ret ? (
        <Alert tone="warning" title="Return requested">
          {ret.reason}
        </Alert>
      ) : null}
      {o.status === "CANCELLED" && o.cancelReason ? <Alert tone="info" title={`Cancelled by ${String(o.cancelledBy ?? "").toLowerCase() || "store"}`}>{o.cancelReason}</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          {canEdit ? (
            <Card>
              <CardHeader title="Next steps" />
              <CardBody>
                <OrderActions storeId={storeId} orderId={orderId} status={o.status as OrderStatus} paymentStatus={o.paymentStatus} inventoryState={o.inventoryState} total={o.total} canEdit={canEdit} />
                {["CANCELLED", "RETURN_REJECTED", "RETURNED", "RTO"].includes(o.status) && !(["RTO", "RETURNED"].includes(o.status) && o.inventoryState === "DEDUCTED") && o.paymentStatus !== "COLLECTED" ? <p className="text-sm text-fg-muted">This order is closed. No further actions.</p> : null}
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader title={`Items (${o.items.reduce((n: number, i: { qty?: number | null }) => n + (i.qty ?? 0), 0)})`} />
            <ul className="divide-y divide-border">
              {o.items.map((i: { productId?: unknown; name?: string | null; variantTitle?: string | null; sku?: string | null; image?: string | null; unitPrice?: number | null; qty?: number | null; lineTotal?: number | null }, idx: number) => (
                <li key={idx} className="flex items-center gap-3 px-5 py-3">
                  <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-surface-2 text-fg-subtle">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {i.image ? <img src={i.image} alt="" className="size-full object-cover" /> : <Package className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={`${base}/products/${String(i.productId)}`} className="font-medium hover:text-brand">
                      {i.name}
                    </Link>
                    <p className="text-xs text-fg-muted">
                      {i.variantTitle && i.variantTitle !== "Default" ? `${i.variantTitle} · ` : ""}
                      {i.sku ? `SKU ${i.sku} · ` : ""}
                      {formatMoney(i.unitPrice ?? 0)} × {i.qty}
                    </p>
                  </div>
                  <span className="tabular-nums">{formatMoney(i.lineTotal ?? 0)}</span>
                </li>
              ))}
            </ul>
            <dl className="space-y-1.5 border-t border-border px-5 py-4 text-sm">
              <Row label="Subtotal" value={formatMoney(o.subtotal)} />
              {o.discount ? <Row label={`Discount${o.couponCode ? ` (${o.couponCode})` : ""}`} value={`−${formatMoney(o.discount)}`} /> : null}
              <Row label="Shipping" value={o.shippingFee ? formatMoney(o.shippingFee) : "Free"} />
              {o.codFee ? <Row label="COD fee" value={formatMoney(o.codFee)} /> : null}
              {o.taxIncluded ? <Row label="Includes GST" value={formatMoney(o.taxIncluded)} muted /> : null}
              <Row label="Total" value={formatMoney(o.total)} strong />
            </dl>
          </Card>

          <Card>
            <CardHeader title="Timeline" />
            <CardBody className="space-y-5">
              {canEdit ? <OrderNoteForm storeId={storeId} orderId={orderId} /> : null}
              <ol className="space-y-4 border-l border-border pl-5">
                {[...timeline].reverse().map((t, i) => (
                  <li key={i} className="relative">
                    <span className="absolute top-1.5 -left-[25px] size-2.5 rounded-full border-2 border-surface bg-fg-subtle" aria-hidden />
                    <p className="text-sm font-medium">{t.title}</p>
                    {t.note ? <p className="text-sm whitespace-pre-line text-fg-muted">{t.note}</p> : null}
                    <p className="text-xs text-fg-subtle">
                      {fmtDateTime(t.at, tz)}
                      {"by" in t && t.by ? ` · ${t.by === "MERCHANT" ? "Store" : t.by === "CUSTOMER" ? "Customer" : "System"}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Customer" />
            <CardBody className="space-y-1 text-sm">
              <p className="font-medium">{a.name}</p>
              <p>
                <a href={`tel:${o.phone}`} className="text-brand hover:underline">
                  {o.phone}
                </a>
              </p>
              <p className="break-all">
                <a href={`mailto:${o.email}`} className="text-brand hover:underline">
                  {o.email}
                </a>
              </p>
              {customer ? (
                <p className="pt-1 text-fg-muted">
                  <Link href={`${base}/customers/${String(customer._id)}`} className="hover:text-fg hover:underline">
                    {customer.ordersCount ?? 0} order{customer.ordersCount === 1 ? "" : "s"} · {customer.registered ? "Registered" : "Guest"}
                  </Link>
                </p>
              ) : (
                <p className="pt-1 text-fg-muted">Guest checkout</p>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Shipping address" />
            <CardBody className="text-sm leading-relaxed">
              <address className="not-italic">
                {a.name}
                <br />
                {a.line1}
                {a.line2 ? (
                  <>
                    <br />
                    {a.line2}
                  </>
                ) : null}
                {a.landmark ? (
                  <>
                    <br />
                    Landmark: {a.landmark}
                  </>
                ) : null}
                <br />
                {a.city}, {a.state} {a.pincode}
                <br />
                {a.phone}
              </address>
            </CardBody>
          </Card>
          {o.fulfillment?.carrier || o.fulfillment?.trackingNumber ? (
            <Card>
              <CardHeader title="Shipment" />
              <CardBody className="space-y-1 text-sm">
                {o.fulfillment.carrier ? <p>{o.fulfillment.carrier}</p> : null}
                {o.fulfillment.trackingNumber ? <p className="text-fg-muted">Tracking: {o.fulfillment.trackingNumber}</p> : null}
                {o.fulfillment.trackingUrl ? (
                  <a href={o.fulfillment.trackingUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-brand hover:underline">
                    Track parcel <ExternalLink className="size-3.5" />
                  </a>
                ) : null}
              </CardBody>
            </Card>
          ) : null}
          <Card>
            <CardHeader title="Payment" />
            <CardBody className="space-y-2 text-sm">
              <Row label="Method" value="Cash on delivery" />
              <Row label="Status" value={<PaymentStatusBadge status={o.paymentStatus} />} />
              {payments.map((pr) => (
                <div key={String(pr._id)} className="rounded-md bg-surface-2/60 px-3 py-2">
                  <p className="font-medium">
                    {pr.kind === "REFUND" ? "Refund" : "Collected"} {formatMoney(pr.amount)}
                  </p>
                  <p className="text-xs text-fg-muted">
                    {fmtDateTime(pr.occurredAt, tz)}
                    {pr.reference ? ` · Ref ${pr.reference}` : ""}
                  </p>
                </div>
              ))}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, strong, muted }: { label: string; value: React.ReactNode; strong?: boolean; muted?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 ${strong ? "border-t border-border pt-2 font-semibold" : ""} ${muted ? "text-fg-muted" : ""}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
