import "server-only";
import { Types } from "mongoose";
import { withTransaction } from "@/lib/db/connect";
import { AppError, isMongoDuplicate } from "@/lib/errors";
import { env } from "@/lib/env";
import { randomToken, sha256 } from "@/lib/auth/password";
import { invalidateTenant } from "@/lib/cache";
import { formatMoney } from "@/lib/money";
import { Order, OrderEvent, Coupon, CouponRedemption, Counter, Customer, Product, Cart, User, StoreSettings, Store } from "@/models";
import { placeOrderSchema } from "@/features/checkout/schemas";
import { priceCart } from "@/features/checkout/pricing";
import { buildLines, loadPricingRules, toCouponRule, type CartOwner } from "./cart.service";
import { reserveStock, maybeLowStock } from "./inventory.service";
import { loadPublicStore, type PublicStore } from "./storefront.service";
import { enqueueEmail, notifyMerchantInbox } from "./notification.service";
import { audit } from "@/server/audit";
import { rateLimit } from "@/lib/security/rate-limit";

export type PlacedOrder = { orderId: string; number: number; accessToken: string | null; total: number };

/**
 * Places a COD order.
 *
 * Everything that must be consistent happens inside ONE MongoDB transaction:
 *   price recomputation from current catalogue → coupon checks + atomic redemption →
 *   order number allocation → atomic stock reservation → order + event → cart cleared.
 * The (storeId, idempotencyKey) unique index makes double submissions return the same order.
 */
export async function placeOrder(owner: CartOwner, raw: unknown, ip: string): Promise<PlacedOrder> {
  const input = placeOrderSchema.parse(raw);
  const store = await loadPublicStore(owner.storeId);
  if (!store) throw new AppError("NOT_FOUND", "Store not found");
  assertStoreAcceptsOrders(store);
  if (!owner.customerId && !store.checkout.guestCheckout) throw new AppError("UNAUTHENTICATED", "Please sign in to place your order");
  await rateLimit(`checkout:${owner.storeId}:${ip}`, 20, 600);

  const storeId = new Types.ObjectId(owner.storeId);
  const existing = await Order.findOne({ storeId, idempotencyKey: input.idempotencyKey }).select("number total").lean();
  if (existing) return { orderId: String(existing._id), number: existing.number, accessToken: null, total: existing.total };

  const accessToken = owner.customerId ? null : randomToken(24);
  let result: PlacedOrder;
  try {
    result = await withTransaction(async (session) => {
      const cartFilter = owner.customerId ? { storeId, customerId: new Types.ObjectId(owner.customerId) } : { storeId, token: sha256(owner.guestToken ?? "") };
      const cart = await Cart.findOne(cartFilter).session(session).lean();
      if (!cart?.items?.length) throw new AppError("BAD_REQUEST", "Your cart is empty");

      // Customer record (guest checkouts get an unregistered customer profile per store).
      const email = input.email;
      let customer = owner.customerId
        ? await Customer.findOne({ storeId, _id: new Types.ObjectId(owner.customerId) }).session(session)
        : await Customer.findOne({ storeId, email }).session(session);
      if (!customer) {
        [customer] = await Customer.create([{ storeId, email, name: input.address.name, phone: input.address.phone, registered: false }], { session });
      }
      if (customer.status !== "ACTIVE") throw new AppError("FORBIDDEN", "This account cannot place orders. Please contact the store.");
      const isFirstOrder = customer.ordersCount === 0;

      const built = await buildLines(storeId, cart.items, session);
      const problem = built.find((b) => b.line.issue);
      if (problem) throw new AppError("OUT_OF_STOCK", `${problem.line.name}: ${problem.line.issue}. Please update your cart.`);

      const rules = await loadPricingRules(storeId, session);
      const couponDoc = cart.couponCode ? await Coupon.findOne({ storeId, code: cart.couponCode }).session(session).lean() : null;
      if (cart.couponCode && !couponDoc) throw new AppError("VALIDATION", "Your coupon code is no longer valid. Remove it to continue.");
      const pricing = priceCart({
        lines: built.map((b) => ({ productId: b.line.productId, variantId: b.line.variantId, unitPrice: b.line.unitPrice, qty: b.line.qty, collectionIds: (b.p?.collectionIds ?? []).map(String), taxRateBp: b.p?.taxRateBp ?? 0 })),
        coupon: couponDoc ? toCouponRule(couponDoc) : null,
        couponContext: { isFirstOrder, now: new Date() },
        shipping: rules.shipping,
        cod: rules.cod,
        address: { state: input.address.state, pincode: input.address.pincode },
        paymentMethod: "COD",
      });
      if (pricing.coupon && !pricing.coupon.applied) throw new AppError("VALIDATION", pricing.coupon.error ?? "Coupon cannot be applied");
      if (!pricing.serviceable) throw new AppError("VALIDATION", "Sorry, we don't deliver to this PIN code yet", { "address.pincode": "Not serviceable" });
      if (!pricing.cod.available) throw new AppError("VALIDATION", pricing.cod.reason ?? "Cash on delivery is unavailable");
      // The customer must have reviewed the exact amount we are about to charge.
      if (pricing.total !== input.expectedTotal) throw new AppError("CONFLICT", "Prices or availability changed. Please review your order total.");

      const orderId = new Types.ObjectId();
      const counter = await Counter.findOneAndUpdate({ storeId, name: "order" }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after", session });
      const number = counter!.seq;

      await reserveStock(storeId, built.map((b) => ({ variantId: b.v!._id as Types.ObjectId, productId: b.v!.productId as Types.ObjectId, qty: b.line.qty })), String(orderId), session);

      if (couponDoc) {
        const customerKey = String(customer._id);
        const used = await Coupon.updateOne(
          { _id: couponDoc._id, storeId, active: true, $or: [{ usageLimit: null }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }] },
          { $inc: { usedCount: 1 } },
          { session },
        );
        if (used.modifiedCount !== 1) throw new AppError("VALIDATION", "This coupon has reached its usage limit");
        if (couponDoc.perCustomerLimit) {
          // Race-safe per-customer counter: conditional increment; a second concurrent redemption
          // conflicts on the same document and is retried by the transaction, then fails here.
          const name = `coupon:${couponDoc._id}:${customerKey}`;
          const c = await Counter.findOneAndUpdate({ storeId, name, seq: { $lt: couponDoc.perCustomerLimit } }, { $inc: { seq: 1 } }, { session, returnDocument: "after" });
          if (!c) {
            const exists = await Counter.findOne({ storeId, name }).session(session).lean();
            if (exists) throw new AppError("VALIDATION", "You have already used this coupon");
            await Counter.create([{ storeId, name, seq: 1 }], { session });
          }
        }
        await CouponRedemption.create([{ storeId, couponId: couponDoc._id, orderId, customerKey, amount: pricing.discount }], { session });
      }

      await Order.create(
        [
          {
            _id: orderId,
            storeId,
            number,
            customerId: customer._id,
            email,
            phone: input.address.phone,
            shippingAddress: { ...input.address },
            items: built.map((b, i) => ({
              productId: b.v!.productId,
              variantId: b.v!._id,
              name: b.line.name,
              variantTitle: b.line.variantTitle,
              sku: b.v!.sku ?? "",
              image: b.line.image ?? "",
              unitPrice: b.line.unitPrice,
              mrp: b.line.mrp,
              qty: b.line.qty,
              lineTotal: b.line.lineTotal,
              lineDiscount: pricing.lineDiscounts[i] ?? 0,
              taxRateBp: b.p?.taxRateBp ?? 0,
              categoryId: b.p?.categoryId ?? null,
            })),
            currency: store.currency,
            subtotal: pricing.subtotal,
            discount: pricing.discount,
            shippingFee: pricing.shippingFee,
            codFee: pricing.codFee,
            taxIncluded: pricing.taxIncluded,
            total: pricing.total,
            couponCode: couponDoc?.code ?? null,
            couponId: couponDoc?._id ?? null,
            status: "PLACED",
            paymentMethod: "COD",
            paymentStatus: "PENDING",
            inventoryState: "RESERVED",
            customerNote: store.checkout.orderNotes ? input.note : "",
            accessTokenHash: accessToken ? sha256(accessToken) : null,
            idempotencyKey: input.idempotencyKey,
            isFirstOrder,
            placedAt: new Date(),
          },
        ],
        { session },
      );
      await OrderEvent.create([{ storeId, orderId, type: "placed", toStatus: "PLACED", actorType: "CUSTOMER", actorId: customer._id }], { session });

      const customerUpdate: Record<string, unknown> = { $inc: { ordersCount: 1 }, $set: { lastOrderAt: new Date(), ...(customer.name ? {} : { name: input.address.name }), ...(customer.phone ? {} : { phone: input.address.phone }) } };
      if (input.saveAddress && owner.customerId && customer.addresses.length < 10 && !(customer.addresses as { line1: string; pincode: string }[]).some((a) => a.line1 === input.address.line1 && a.pincode === input.address.pincode)) {
        customerUpdate.$push = { addresses: { ...input.address, isDefault: customer.addresses.length === 0 } };
      }
      await Customer.updateOne({ _id: customer._id, storeId }, customerUpdate, { session });
      for (const b of built) await Product.updateOne({ _id: b.v!.productId, storeId }, { $inc: { salesCount: b.line.qty } }, { session });
      await Cart.deleteOne({ _id: cart._id, storeId }, { session });
      await audit({ storeId: owner.storeId, actorType: "CUSTOMER", actorId: String(customer._id), action: "order.placed", targetType: "Order", targetId: String(orderId), metadata: { number, total: pricing.total }, ip }, session);

      return { orderId: String(orderId), number, accessToken, total: pricing.total, variantIds: built.map((b) => b.v!._id as Types.ObjectId) } as PlacedOrder & { variantIds: Types.ObjectId[] };
    });
  } catch (err) {
    if (isMongoDuplicate(err) && String((err as Error).message).includes("idempotencyKey")) {
      const o = await Order.findOne({ storeId, idempotencyKey: input.idempotencyKey }).select("number total").lean();
      if (o) return { orderId: String(o._id), number: o.number, accessToken: null, total: o.total };
    }
    throw err;
  }

  // Post-commit side effects (durable outbox; failures never roll back the order).
  await invalidateTenant(owner.storeId);
  const variantIds = (result as PlacedOrder & { variantIds?: Types.ObjectId[] }).variantIds ?? [];
  for (const v of variantIds) await maybeLowStock(storeId, v).catch(() => undefined);
  await sendOrderPlacedNotifications(store, result, input.email).catch((e) => console.error("[checkout] notify failed", e));
  return { orderId: result.orderId, number: result.number, accessToken: result.accessToken, total: result.total };
}

export function assertStoreAcceptsOrders(store: PublicStore) {
  if (store.status === "SUSPENDED") throw new AppError("STORE_UNAVAILABLE", "This store is temporarily unavailable and is not accepting orders");
  if (!store.open) throw new AppError("STORE_UNAVAILABLE", "This store is not accepting orders right now");
  if (!store.checkout.codEnabled) throw new AppError("STORE_UNAVAILABLE", "This store is not accepting orders right now");
}

async function sendOrderPlacedNotifications(store: PublicStore, order: PlacedOrder, email: string) {
  const base = store.primaryDomain ? `https://${store.primaryDomain}` : `${env.APP_URL}/store/${store.slug}`;
  const link = order.accessToken ? `${base}/order/${order.orderId}?t=${order.accessToken}` : `${base}/account/orders/${order.orderId}`;
  await enqueueEmail({
    storeId: store.id,
    event: "order.placed",
    to: email,
    subject: `Order #${order.number} confirmed — ${store.name}`,
    brand: { name: store.name, supportEmail: store.contact.email },
    title: `Thanks for your order #${order.number}`,
    paragraphs: [`We've received your order for ${formatMoney(order.total)}. You'll pay in cash when it's delivered.`, "We'll email you when it ships."],
    cta: { label: "View your order", url: link },
    dedupeKey: `order.placed:${order.orderId}`,
  });
  await notifyMerchantInbox(store.id, "new_order", `New order #${order.number}`, `${formatMoney(order.total)} · Cash on delivery`, `/orders/${order.orderId}`);
  const settings = await StoreSettings.findOne({ storeId: new Types.ObjectId(store.id) }).select("notifications").lean();
  if (settings?.notifications?.orderEmailsToMerchant !== false) {
    const owner = await storeOwnerEmail(store.id);
    if (owner) {
      await enqueueEmail({
        storeId: store.id,
        event: "merchant.new_order",
        to: owner,
        subject: `New order #${order.number} on ${store.name}`,
        brand: { name: "CommerceOS" },
        title: `You received order #${order.number}`,
        paragraphs: [`Total ${formatMoney(order.total)} (cash on delivery).`, "Confirm the order to start fulfilment."],
        cta: { label: "Open order", url: `${env.APP_URL}/merchant/${store.id}/orders/${order.orderId}` },
        dedupeKey: `merchant.new_order:${order.orderId}`,
      });
    }
  }
}

async function storeOwnerEmail(storeId: string): Promise<string | null> {
  const s = await Store.findById(storeId).select("ownerId").lean();
  if (!s) return null;
  const u = await User.findById(s.ownerId).select("email").lean();
  return u?.email ?? null;
}
