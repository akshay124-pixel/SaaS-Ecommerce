import "server-only";
import { getCustomerOrder } from "@/server/services/order.service";
import { customerMayCancel, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/features/orders/state";
import type { OrderStatus, PaymentStatus } from "@/models/commerce";
import type { PublicStore } from "@/server/services/storefront.service";

export type CustomerOrderView = {
  id: string;
  number: number;
  status: OrderStatus;
  statusLabel: string;
  paymentLabel: string;
  placedAt: string;
  email: string;
  items: { name: string; variantTitle: string; image: string | null; qty: number; unitPrice: number; lineTotal: number }[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  codFee: number;
  total: number;
  couponCode: string | null;
  address: { name: string; phone: string; lines: string };
  tracking: { carrier: string; number: string; url: string } | null;
  timeline: { status: string; label: string; at: string }[];
  cancelReason: string | null;
  returnRequest: { status: string; reason: string; merchantNote: string } | null;
  canCancel: boolean;
  canReturn: boolean;
};

/** Builds the customer-safe view of an order. Internal fields (notes, token hash) never leave. */
export async function loadCustomerOrderView(store: PublicStore, customerId: string | null, orderId: string, token: string | null): Promise<CustomerOrderView | null> {
  const res = await getCustomerOrder(store.id, customerId, orderId, token);
  if (!res) return null;
  const { order: o, events, returnRequest } = res;
  const status = o.status as OrderStatus;
  const a = o.shippingAddress ?? {};
  const deliveredAt = o.fulfillment?.deliveredAt ? new Date(o.fulfillment.deliveredAt) : null;
  const withinWindow = deliveredAt ? Date.now() - deliveredAt.getTime() <= store.returns.windowDays * 86400_000 : false;
  const trackingUrl = o.fulfillment?.trackingUrl && /^https:\/\//.test(o.fulfillment.trackingUrl) ? o.fulfillment.trackingUrl : "";
  return {
    id: String(o._id),
    number: o.number,
    status,
    statusLabel: ORDER_STATUS_LABEL[status] ?? status,
    paymentLabel: PAYMENT_STATUS_LABEL[o.paymentStatus as PaymentStatus] ?? o.paymentStatus,
    placedAt: new Date(o.placedAt).toISOString(),
    email: o.email,
    items: o.items.map((i: Record<string, unknown>) => ({ name: String(i.name ?? ""), variantTitle: i.variantTitle && i.variantTitle !== "Default" ? String(i.variantTitle) : "", image: (i.image as string) || null, qty: Number(i.qty ?? 0), unitPrice: Number(i.unitPrice ?? 0), lineTotal: Number(i.lineTotal ?? 0) })),
    subtotal: o.subtotal,
    discount: o.discount ?? 0,
    shippingFee: o.shippingFee ?? 0,
    codFee: o.codFee ?? 0,
    total: o.total,
    couponCode: o.couponCode ?? null,
    address: { name: a.name ?? "", phone: a.phone ?? "", lines: [a.line1, a.line2, a.landmark, a.city, a.state, a.pincode].filter(Boolean).join(", ") },
    tracking: o.fulfillment?.trackingNumber || o.fulfillment?.carrier ? { carrier: o.fulfillment.carrier ?? "", number: o.fulfillment.trackingNumber ?? "", url: trackingUrl } : null,
    timeline: [{ status: "PLACED", label: ORDER_STATUS_LABEL.PLACED, at: new Date(o.placedAt).toISOString() }].concat(events
      .filter((e: { toStatus?: string | null }) => e.toStatus)
      .map((e: { toStatus?: string | null; createdAt: Date }) => ({ status: String(e.toStatus), label: ORDER_STATUS_LABEL[e.toStatus as OrderStatus] ?? String(e.toStatus), at: new Date(e.createdAt).toISOString() }))),
    cancelReason: o.cancelReason ?? null,
    returnRequest: returnRequest ? { status: String(returnRequest.status ?? ""), reason: String(returnRequest.reason ?? ""), merchantNote: String(returnRequest.merchantNote ?? "") } : null,
    canCancel: customerMayCancel(status, store.cancelUntil),
    canReturn: store.returns.enabled && status === "DELIVERED" && withinWindow && !returnRequest,
  };
}
