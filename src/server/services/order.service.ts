import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { Types, type ClientSession } from "mongoose";
import { z } from "zod";
import { withTransaction } from "@/lib/db/connect";
import { AppError } from "@/lib/errors";
import { env } from "@/lib/env";
import { invalidateTenant } from "@/lib/cache";
import { formatMoney, toMajorString } from "@/lib/money";
import { toCsv } from "@/lib/security/csv";
import { isSafeHref } from "@/lib/security/url";
import { Order, OrderEvent, PaymentRecord, Coupon, CouponRedemption, Counter, Customer, Product, ReturnRequest, Store, StoreSettings } from "@/models";
import { ORDER_STATUSES, type OrderStatus, type PaymentStatus } from "@/models/commerce";
import { canTransition, canCollectCod, canTransitionPayment, customerMayCancel, ORDER_STATUS_LABEL } from "@/features/orders/state";
import { assertPermission, oid, type MerchantCtx } from "@/server/context";
import { audit } from "@/server/audit";
import { deductStock, releaseStock, restockReturned, refreshProductAggregates, type StockLine } from "./inventory.service";
import { enqueueEmail } from "./notification.service";
import { escapeRegex } from "./media.service";
import { zonedDayStart, addDays } from "@/features/analytics/time";

type OrderDoc = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;
async function loadOrder(storeId: Types.ObjectId, id: string, session?: ClientSession) {
  return Order.findOne({ _id: oid(id), storeId }).session(session ?? null).lean();
}

function stockLines(o: { items: { variantId: unknown; productId: unknown; qty?: number | null }[] }): StockLine[] {
  return o.items.map((i) => ({ variantId: i.variantId as Types.ObjectId, productId: i.productId as Types.ObjectId, qty: i.qty ?? 0 }));
}

/* ───────────── Queries ───────────── */

async function storeTimezone(storeId: Types.ObjectId) {
  const st = await Store.findById(storeId).select("timezone").lean();
  return st?.timezone ?? "Asia/Kolkata";
}

export type OrderListQuery = { status?: string; payment?: string; q?: string; from?: string; to?: string; page?: number };

/** Date filters are whole days in the store's timezone (not UTC). */
function listFilter(storeId: Types.ObjectId, q: OrderListQuery, tz = "Asia/Kolkata") {
  const filter: Record<string, unknown> = { storeId };
  if (q.status && (ORDER_STATUSES as readonly string[]).includes(q.status)) filter.status = q.status;
  if (q.status === "open") filter.status = { $in: ["PLACED", "CONFIRMED", "PROCESSING", "PACKED"] };
  if (q.payment && ["PENDING", "COLLECTED", "FAILED", "REFUND_PENDING", "REFUNDED"].includes(q.payment)) filter.paymentStatus = q.payment;
  const range: Record<string, Date> = {};
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (q.from && day.test(q.from)) range.$gte = zonedDayStart(q.from, tz);
  if (q.to && day.test(q.to)) range.$lt = zonedDayStart(addDays(q.to, 1), tz);
  if (Object.keys(range).length) filter.placedAt = range;
  if (q.q) {
    const term = q.q.trim().replace(/^#/, "");
    filter.$or = /^\d+$/.test(term)
      ? [{ number: Number(term) }, { phone: { $regex: escapeRegex(term) } }]
      : [{ email: { $regex: escapeRegex(term), $options: "i" } }, { "shippingAddress.name": { $regex: escapeRegex(term), $options: "i" } }];
  }
  return filter;
}

export async function listOrders(ctx: MerchantCtx, q: OrderListQuery) {
  assertPermission(ctx, "orders.view");
  const limit = 25;
  const page = Math.max(1, Number(q.page) || 1);
  const filter = listFilter(ctx.storeOid, q, await storeTimezone(ctx.storeOid));
  const [items, total, counts] = await Promise.all([
    Order.find(filter).sort({ placedAt: -1 }).skip((page - 1) * limit).limit(limit).select("number email shippingAddress.name shippingAddress.city status paymentStatus total placedAt items.qty").lean(),
    Order.countDocuments(filter),
    Order.aggregate<{ _id: string; n: number }>([{ $match: { storeId: ctx.storeOid } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)), statusCounts: Object.fromEntries(counts.map((c) => [c._id, c.n])) as Record<string, number> };
}

export async function getOrderDetail(ctx: MerchantCtx, id: string) {
  assertPermission(ctx, "orders.view");
  const order = await loadOrder(ctx.storeOid, id);
  if (!order) throw new AppError("NOT_FOUND", "Order not found");
  const [events, payments, ret, customer] = await Promise.all([
    OrderEvent.find({ storeId: ctx.storeOid, orderId: order._id }).sort({ createdAt: 1 }).lean(),
    PaymentRecord.find({ storeId: ctx.storeOid, orderId: order._id }).sort({ occurredAt: 1 }).lean(),
    ReturnRequest.findOne({ storeId: ctx.storeOid, orderId: order._id }).lean(),
    order.customerId ? Customer.findOne({ storeId: ctx.storeOid, _id: order.customerId }).select("name email phone ordersCount registered").lean() : null,
  ]);
  return { order, events, payments, returnRequest: ret, customer };
}

/* ───────────── Status transitions ───────────── */

const transitionSchema = z.object({
  to: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(500).default(""),
  carrier: z.string().trim().max(60).default(""),
  trackingNumber: z.string().trim().max(80).default(""),
  trackingUrl: z.string().trim().max(500).refine((v) => v === "" || (isSafeHref(v) && /^https?:/.test(v)), "Enter a valid https:// tracking link").default(""),
  reason: z.string().trim().max(300).default(""),
});

type Actor = { type: "MERCHANT" | "CUSTOMER" | "SYSTEM"; id: string | null };

/**
 * Applies one status transition atomically. The conditional update on the current status
 * (compare-and-set) plus the inventoryState guard guarantee stock effects happen exactly once
 * even under concurrent requests.
 */
async function transition(storeId: Types.ObjectId, id: string, to: OrderStatus, actor: Actor, extra: z.infer<typeof transitionSchema>) {
  return withTransaction(async (session) => {
    const order = await loadOrder(storeId, id, session);
    if (!order) throw new AppError("NOT_FOUND", "Order not found");
    const from = order.status as OrderStatus;
    if (!canTransition(from, to)) throw new AppError("BAD_REQUEST", `An order that is ${ORDER_STATUS_LABEL[from].toLowerCase()} cannot be marked ${ORDER_STATUS_LABEL[to].toLowerCase()}`);
    const set: Record<string, unknown> = { status: to };
    const actorId = actor.id;

    if (to === "SHIPPED") {
      if (order.inventoryState === "RESERVED") {
        await deductStock(storeId, stockLines(order), id, actorId, session);
        set.inventoryState = "DEDUCTED";
      }
      set["fulfillment.shippedAt"] = new Date();
      if (extra.carrier) set["fulfillment.carrier"] = extra.carrier;
      if (extra.trackingNumber) set["fulfillment.trackingNumber"] = extra.trackingNumber;
      if (extra.trackingUrl) set["fulfillment.trackingUrl"] = extra.trackingUrl;
    }
    if (to === "CANCELLED") {
      if (order.inventoryState === "RESERVED") {
        await releaseStock(storeId, stockLines(order), id, actorId, session);
        set.inventoryState = "RELEASED";
      }
      set.cancelReason = extra.reason || extra.note || null;
      set.cancelledAt = new Date();
      set.cancelledBy = actor.type;
      // Void the coupon redemption so the usage is returned.
      if (order.couponId) {
        const red = await CouponRedemption.findOneAndUpdate({ storeId, couponId: order.couponId, orderId: order._id, voidedAt: null }, { $set: { voidedAt: new Date() } }, { session });
        if (red) {
          await Coupon.updateOne({ _id: order.couponId, storeId, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } }, { session });
          await Counter.updateOne({ storeId, name: `coupon:${order.couponId}:${red.customerKey}`, seq: { $gt: 0 } }, { $inc: { seq: -1 } }, { session });
        }
      }
      for (const i of order.items) await Product.updateOne({ _id: i.productId, storeId, salesCount: { $gte: i.qty ?? 0 } }, { $inc: { salesCount: -(i.qty ?? 0) } }, { session });
      if (order.customerId) await Customer.updateOne({ _id: order.customerId, storeId, ordersCount: { $gt: 0 } }, { $inc: { ordersCount: -1 } }, { session });
    }
    if (to === "DELIVERED") {
      set["fulfillment.deliveredAt"] = new Date();
      if (order.customerId) await Customer.updateOne({ _id: order.customerId, storeId }, { $inc: { totalSpent: order.total } }, { session });
    }
    if (to === "RETURNED" && order.paymentStatus === "COLLECTED") set.paymentStatus = "REFUND_PENDING";

    const res = await Order.updateOne({ _id: order._id, storeId, status: from }, { $set: set }, { session });
    if (res.modifiedCount !== 1) throw new AppError("CONFLICT", "This order was updated by someone else. Refresh and try again.");
    await OrderEvent.create([{ storeId, orderId: order._id, type: "status", fromStatus: from, toStatus: to, note: extra.note || extra.reason, actorType: actor.type, actorId }], { session });
    await audit({ storeId: String(storeId), actorType: actor.type === "MERCHANT" ? "MERCHANT" : actor.type === "CUSTOMER" ? "CUSTOMER" : "SYSTEM", actorId, action: `order.${to.toLowerCase()}`, targetType: "Order", targetId: id, metadata: { from, number: order.number } }, session);
    return { order, from };
  });
}

export async function updateOrderStatus(ctx: MerchantCtx, id: string, raw: unknown) {
  assertPermission(ctx, "orders.edit");
  const input = transitionSchema.parse(raw);
  if (input.to === "RETURN_REQUESTED") throw new AppError("BAD_REQUEST", "Returns are requested by customers");
  const { order } = await transition(ctx.storeOid, id, input.to, { type: "MERCHANT", id: ctx.userId }, input);
  await afterStatusChange(ctx.storeId, order, input.to, input);
  return { ok: true };
}

async function afterStatusChange(storeId: string, order: OrderDoc, to: OrderStatus, extra: { carrier?: string; trackingNumber?: string; trackingUrl?: string; reason?: string }) {
  await invalidateTenant(storeId);
  for (const i of order.items) await refreshProductAggregates(order.storeId as Types.ObjectId, i.productId as Types.ObjectId).catch(() => undefined);
  const notifyOn: Partial<Record<OrderStatus, { subject: string; lines: string[] }>> = {
    CONFIRMED: { subject: "has been confirmed", lines: ["Your order has been confirmed and is being prepared."] },
    SHIPPED: { subject: "has shipped", lines: ["Good news — your order is on its way.", extra.carrier ? `Carrier: ${extra.carrier}${extra.trackingNumber ? ` · Tracking: ${extra.trackingNumber}` : ""}` : "", `Please keep ${formatMoney(order.total)} ready in cash for the delivery.`].filter(Boolean) },
    OUT_FOR_DELIVERY: { subject: "is out for delivery", lines: [`Your order will be delivered today. Amount payable: ${formatMoney(order.total)}.`] },
    DELIVERED: { subject: "has been delivered", lines: ["Your order has been delivered. We hope you love it!"] },
    CANCELLED: { subject: "has been cancelled", lines: ["Your order has been cancelled.", extra.reason ? `Reason: ${extra.reason}` : ""].filter(Boolean) },
    RETURN_APPROVED: { subject: "return approved", lines: ["Your return request has been approved. The store will contact you about pickup."] },
    RETURN_REJECTED: { subject: "return update", lines: ["Your return request could not be approved. Please contact the store for details."] },
  };
  const msg = notifyOn[to];
  if (!msg) return;
  const store = await Store.findById(order.storeId).select("name slug email").lean();
  if (!store) return;
  await enqueueEmail({
    storeId,
    event: `order.${to.toLowerCase()}`,
    to: order.email,
    subject: `Order #${order.number} ${msg.subject} — ${store.name}`,
    brand: { name: store.name, supportEmail: store.email },
    title: `Order #${order.number} ${msg.subject}`,
    paragraphs: msg.lines,
    dedupeKey: `order.${to}:${order._id}`,
  });
}

/* ───────────── Payments (COD) ───────────── */

const collectSchema = z.object({ amount: z.number().int().min(0), reference: z.string().trim().max(120).default("") });

/** Records COD cash collected. Only possible after delivery; amount must equal the order total. */
export async function recordCodCollection(ctx: MerchantCtx, id: string, raw: unknown) {
  assertPermission(ctx, "orders.edit");
  const input = collectSchema.parse(raw);
  await withTransaction(async (session) => {
    const order = await loadOrder(ctx.storeOid, id, session);
    if (!order) throw new AppError("NOT_FOUND", "Order not found");
    if (!canCollectCod(order.status as OrderStatus)) throw new AppError("BAD_REQUEST", "Cash can only be recorded after the order is delivered");
    if (!canTransitionPayment(order.paymentStatus as PaymentStatus, "COLLECTED")) throw new AppError("BAD_REQUEST", "Payment has already been recorded for this order");
    if (input.amount !== order.total) throw new AppError("VALIDATION", `The collected amount must equal the order total (${formatMoney(order.total)})`);
    const res = await Order.updateOne({ _id: order._id, storeId: ctx.storeOid, paymentStatus: order.paymentStatus }, { $set: { paymentStatus: "COLLECTED" } }, { session });
    if (res.modifiedCount !== 1) throw new AppError("CONFLICT", "Payment status changed. Refresh and try again.");
    await PaymentRecord.create([{ storeId: ctx.storeOid, orderId: order._id, kind: "COLLECTION", amount: input.amount, status: "COLLECTED", reference: input.reference, recordedBy: ctx.userId, occurredAt: new Date() }], { session });
    await OrderEvent.create([{ storeId: ctx.storeOid, orderId: order._id, type: "payment", note: `COD collected ${formatMoney(input.amount)}`, actorType: "MERCHANT", actorId: ctx.userId }], { session });
    await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "order.cod_collected", targetType: "Order", targetId: id, metadata: { amount: input.amount } }, session);
  });
  await invalidateTenant(ctx.storeId);
}

export async function markCodFailed(ctx: MerchantCtx, id: string, note: string) {
  assertPermission(ctx, "orders.edit");
  const order = await loadOrder(ctx.storeOid, id);
  if (!order) throw new AppError("NOT_FOUND", "Order not found");
  if (!canTransitionPayment(order.paymentStatus as PaymentStatus, "FAILED")) throw new AppError("BAD_REQUEST", "Payment status cannot be changed to failed");
  await Order.updateOne({ _id: order._id, storeId: ctx.storeOid, paymentStatus: order.paymentStatus }, { $set: { paymentStatus: "FAILED" } });
  await OrderEvent.create({ storeId: ctx.storeOid, orderId: order._id, type: "payment", note: `COD collection failed${note ? `: ${note.slice(0, 300)}` : ""}`, actorType: "MERCHANT", actorId: ctx.userId });
}

export async function recordRefund(ctx: MerchantCtx, id: string, raw: unknown) {
  assertPermission(ctx, "orders.edit");
  const input = collectSchema.parse(raw);
  await withTransaction(async (session) => {
    const order = await loadOrder(ctx.storeOid, id, session);
    if (!order) throw new AppError("NOT_FOUND", "Order not found");
    if (!canTransitionPayment(order.paymentStatus as PaymentStatus, "REFUNDED")) throw new AppError("BAD_REQUEST", "There is no collected payment to refund");
    if (input.amount <= 0 || input.amount > order.total) throw new AppError("VALIDATION", "Refund must be between ₹1 and the order total");
    await Order.updateOne({ _id: order._id, storeId: ctx.storeOid, paymentStatus: order.paymentStatus }, { $set: { paymentStatus: "REFUNDED" } }, { session });
    await PaymentRecord.create([{ storeId: ctx.storeOid, orderId: order._id, kind: "REFUND", amount: input.amount, status: "REFUNDED", reference: input.reference, recordedBy: ctx.userId, occurredAt: new Date() }], { session });
    await OrderEvent.create([{ storeId: ctx.storeOid, orderId: order._id, type: "payment", note: `Refunded ${formatMoney(input.amount)}`, actorType: "MERCHANT", actorId: ctx.userId }], { session });
    await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "order.refunded", targetType: "Order", targetId: id, metadata: { amount: input.amount } }, session);
  });
}

/** Physical receipt of an RTO / returned parcel. Restocks exactly once (inventoryState guard). */
export async function receiveReturnedGoods(ctx: MerchantCtx, id: string, opts: { restock: boolean }) {
  assertPermission(ctx, "orders.edit");
  await withTransaction(async (session) => {
    const order = await loadOrder(ctx.storeOid, id, session);
    if (!order) throw new AppError("NOT_FOUND", "Order not found");
    if (!["RTO", "RETURNED"].includes(order.status)) throw new AppError("BAD_REQUEST", "Only returned or RTO orders can be received");
    if (order.inventoryState !== "DEDUCTED") throw new AppError("BAD_REQUEST", "Stock for this order has already been handled");
    const res = await Order.updateOne({ _id: order._id, storeId: ctx.storeOid, inventoryState: "DEDUCTED" }, { $set: { inventoryState: "RESTOCKED" } }, { session });
    if (res.modifiedCount !== 1) throw new AppError("CONFLICT", "Already processed");
    if (opts.restock) await restockReturned(ctx.storeOid, stockLines(order), id, ctx.userId, order.status === "RTO" ? "RTO_RESTOCKED" : "RETURN_RESTOCKED", session);
    await ReturnRequest.updateOne({ storeId: ctx.storeOid, orderId: order._id }, { $set: { status: "RECEIVED", restocked: opts.restock } }, { session });
    await OrderEvent.create([{ storeId: ctx.storeOid, orderId: order._id, type: "inventory", note: opts.restock ? "Goods received and restocked" : "Goods received (not restocked — damaged/unsellable)", actorType: "MERCHANT", actorId: ctx.userId }], { session });
  });
  await invalidateTenant(ctx.storeId);
}

export async function addOrderNote(ctx: MerchantCtx, id: string, body: string) {
  assertPermission(ctx, "orders.edit");
  const text = body.trim().slice(0, 2000);
  if (!text) throw new AppError("VALIDATION", "Note cannot be empty");
  const res = await Order.updateOne({ _id: oid(id), storeId: ctx.storeOid }, { $push: { adminNotes: { $each: [{ body: text, authorId: new Types.ObjectId(ctx.userId) }], $slice: -100 } } });
  if (!res.matchedCount) throw new AppError("NOT_FOUND", "Order not found");
}

/* ───────────── Returns ───────────── */

export async function decideReturn(ctx: MerchantCtx, id: string, approve: boolean, note: string) {
  assertPermission(ctx, "orders.edit");
  const to: OrderStatus = approve ? "RETURN_APPROVED" : "RETURN_REJECTED";
  const { order } = await transition(ctx.storeOid, id, to, { type: "MERCHANT", id: ctx.userId }, transitionSchema.parse({ to, note }));
  await ReturnRequest.updateOne({ storeId: ctx.storeOid, orderId: order._id }, { $set: { status: approve ? "APPROVED" : "REJECTED", merchantNote: note.slice(0, 500) } });
  await afterStatusChange(ctx.storeId, order, to, {});
}

/* ───────────── Customer-initiated (storefront) ───────────── */

export async function customerCancelOrder(storeId: string, customerId: string | null, orderId: string, accessToken: string | null, reason: string) {
  const sid = new Types.ObjectId(storeId);
  const order = await loadOrder(sid, orderId);
  if (!order || !ownsOrder(order, customerId, accessToken)) throw new AppError("NOT_FOUND", "Order not found");
  const settings = await StoreSettings.findOne({ storeId: sid }).select("cancellation").lean();
  const until = (settings?.cancellation?.customerCanCancelUntil ?? "CONFIRMED") as "PLACED" | "CONFIRMED" | "PROCESSING" | "NEVER";
  if (!customerMayCancel(order.status as OrderStatus, until)) throw new AppError("BAD_REQUEST", "This order can no longer be cancelled online. Please contact the store.");
  const { order: o } = await transition(sid, orderId, "CANCELLED", { type: "CUSTOMER", id: order.customerId ? String(order.customerId) : null }, transitionSchema.parse({ to: "CANCELLED", reason: reason || "Cancelled by customer" }));
  await afterStatusChange(storeId, o, "CANCELLED", { reason: reason || "Cancelled by customer" });
}

export async function customerRequestReturn(storeId: string, customerId: string | null, orderId: string, accessToken: string | null, reason: string) {
  const sid = new Types.ObjectId(storeId);
  const order = await loadOrder(sid, orderId);
  if (!order || !ownsOrder(order, customerId, accessToken)) throw new AppError("NOT_FOUND", "Order not found");
  const settings = await StoreSettings.findOne({ storeId: sid }).select("returns").lean();
  if (!settings?.returns?.enabled) throw new AppError("BAD_REQUEST", "This store does not accept online return requests. Please contact the store.");
  const deliveredAt = order.fulfillment?.deliveredAt;
  if (order.status !== "DELIVERED" || !deliveredAt) throw new AppError("BAD_REQUEST", "Returns can be requested after delivery");
  if (Date.now() - new Date(deliveredAt).getTime() > (settings.returns.windowDays ?? 7) * 86400_000) throw new AppError("BAD_REQUEST", "The return window for this order has closed");
  const text = reason.trim().slice(0, 1000);
  if (text.length < 5) throw new AppError("VALIDATION", "Please describe the reason for the return");
  await transition(sid, orderId, "RETURN_REQUESTED", { type: "CUSTOMER", id: order.customerId ? String(order.customerId) : null }, transitionSchema.parse({ to: "RETURN_REQUESTED", note: text }));
  await ReturnRequest.create({ storeId: sid, orderId: order._id, customerId: order.customerId, reason: text });
}

/** A customer may view an order if it is theirs (signed in) or they hold its secret access token. */
export function ownsOrder(order: { customerId?: unknown; accessTokenHash?: string | null }, customerId: string | null, accessToken: string | null): boolean {
  if (customerId && order.customerId && String(order.customerId) === customerId) return true;
  if (accessToken && order.accessTokenHash) {
    const a = Buffer.from(createHash("sha256").update(accessToken).digest("hex"));
    const b = Buffer.from(order.accessTokenHash);
    return a.length === b.length && timingSafeEqual(a, b);
  }
  return false;
}

export async function getCustomerOrder(storeId: string, customerId: string | null, orderId: string, accessToken: string | null) {
  const sid = new Types.ObjectId(storeId);
  if (!/^[a-f0-9]{24}$/.test(orderId)) return null;
  const order = await loadOrder(sid, orderId);
  if (!order || !ownsOrder(order, customerId, accessToken)) return null;
  const events = await OrderEvent.find({ storeId: sid, orderId: order._id, type: "status" }).sort({ createdAt: 1 }).lean();
  const ret = await ReturnRequest.findOne({ storeId: sid, orderId: order._id }).lean();
  return { order, events, returnRequest: ret };
}

export async function listCustomerOrders(storeId: string, customerId: string, page = 1) {
  const sid = new Types.ObjectId(storeId);
  return Order.find({ storeId: sid, customerId: new Types.ObjectId(customerId) }).sort({ placedAt: -1 }).skip((page - 1) * 20).limit(20).select("number status paymentStatus total placedAt items.name items.image items.qty").lean();
}

/* ───────────── Export ───────────── */

export async function exportOrdersCsv(ctx: MerchantCtx, q: OrderListQuery) {
  assertPermission(ctx, "exports");
  assertPermission(ctx, "orders.view");
  const orders = await Order.find(listFilter(ctx.storeOid, q, await storeTimezone(ctx.storeOid))).sort({ placedAt: -1 }).limit(20000).lean();
  const store = await Store.findById(ctx.storeOid).select("timezone").lean();
  const tz = store?.timezone ?? "Asia/Kolkata";
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const rows = orders.map((o) => [
    o.number, fmt.format(o.placedAt), o.status, o.paymentStatus, o.shippingAddress?.name, o.email, o.phone, o.shippingAddress?.city, o.shippingAddress?.state, o.shippingAddress?.pincode,
    o.items.reduce((a: number, i: { qty?: number | null }) => a + (i.qty ?? 0), 0), toMajorString(o.subtotal), toMajorString(o.discount), toMajorString(o.shippingFee + o.codFee), toMajorString(o.total), o.couponCode ?? "", o.fulfillment?.carrier ?? "", o.fulfillment?.trackingNumber ?? "",
  ]);
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "export.orders", metadata: { rows: rows.length } });
  return toCsv(["Order", `Placed (${tz})`, "Status", "Payment", "Customer", "Email", "Phone", "City", "State", "PIN", "Items", "Subtotal", "Discount", "Shipping+COD fee", "Total", "Coupon", "Carrier", "Tracking"], rows);
}

export function orderLink(storeId: string, orderId: string) {
  return `${env.APP_URL}/merchant/${storeId}/orders/${orderId}`;
}
