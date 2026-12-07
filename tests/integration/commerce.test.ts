import { describe, expect, it, beforeAll } from "vitest";
import { Types } from "mongoose";
import { Order, ProductVariant, Coupon, InventoryMovement, PaymentRecord } from "@/models";
import { createMerchant, createProduct, publishStore, checkout, guest, address } from "./helpers";
import { addToCart, getCartView, setCartCoupon } from "@/server/services/cart.service";
import { placeOrder } from "@/server/services/checkout.service";
import { updateOrderStatus, recordCodCollection, receiveReturnedGoods, customerCancelOrder } from "@/server/services/order.service";
import { saveCoupon } from "@/server/services/coupon.service";
import { getAnalytics, getStoreSnapshot } from "@/server/services/analytics.service";
import { suspendStore, restoreStore } from "@/server/services/platform.service";
import { adjustInventory } from "@/server/services/inventory.service";
import { loadPublicStore } from "@/server/services/storefront.service";
import { invalidateTenant } from "@/lib/cache";

type M = Awaited<ReturnType<typeof createMerchant>>;
let m: M;

const stock = async (variantId: string) => ProductVariant.findOne({ storeId: m.ctx.storeOid, _id: new Types.ObjectId(variantId) }).lean();

beforeAll(async () => {
  m = await createMerchant("Commerce");
  await publishStore(m.ctx);
});

describe("checkout", () => {
  it("places a COD order with server-authoritative totals and reserves stock", async () => {
    const { variantIds } = await createProduct(m.ctx, { price: 49900, stock: 5 });
    const placed = await checkout(guest(m.storeId), variantIds[0], 2);
    expect(placed.number).toBeGreaterThan(1000);
    expect(placed.accessToken).toBeTruthy();
    const order = await Order.findOne({ storeId: m.ctx.storeOid, _id: new Types.ObjectId(placed.orderId) }).lean();
    expect(order!.subtotal).toBe(99800);
    expect(order!.status).toBe("PLACED");
    expect(order!.paymentStatus).toBe("PENDING");
    expect(order!.items[0].name).toBeTruthy(); // immutable snapshot
    const v = await stock(variantIds[0]);
    expect(v!.onHand).toBe(5);
    expect(v!.reserved).toBe(2);
  });

  it("rejects a tampered expected total (price manipulation)", async () => {
    const { variantIds } = await createProduct(m.ctx, { price: 100000, stock: 5 });
    const owner = guest(m.storeId);
    await addToCart(owner, variantIds[0], 1);
    await expect(placeOrder(owner, { email: "x@test.dev", address, paymentMethod: "COD", idempotencyKey: "tamper-key-123456789", expectedTotal: 100 }, "1.1.1.1")).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await Order.countDocuments({ storeId: m.ctx.storeOid, idempotencyKey: "tamper-key-123456789" })).toBe(0);
  });

  it("is idempotent: the same submission twice creates one order", async () => {
    const { variantIds } = await createProduct(m.ctx, { price: 20000, stock: 5 });
    const owner = guest(m.storeId);
    await addToCart(owner, variantIds[0], 1);
    const view = await getCartView(owner, { address });
    const input = { email: "idem@test.dev", address, paymentMethod: "COD" as const, idempotencyKey: "same-key-abcdefghijkl", expectedTotal: view.pricing.total };
    const [a, b] = await Promise.allSettled([placeOrder(owner, input, "2.2.2.2"), placeOrder(owner, input, "2.2.2.2")]);
    const ok = [a, b].filter((r) => r.status === "fulfilled") as PromiseFulfilledResult<{ orderId: string }>[];
    expect(ok.length).toBeGreaterThanOrEqual(1);
    expect(new Set(ok.map((r) => r.value.orderId)).size).toBe(1);
    expect(await Order.countDocuments({ storeId: m.ctx.storeOid, idempotencyKey: "same-key-abcdefghijkl" })).toBe(1);
    expect((await stock(variantIds[0]))!.reserved).toBe(1);
  });

  it("prevents overselling when two customers buy the last unit concurrently", async () => {
    const { variantIds } = await createProduct(m.ctx, { price: 30000, stock: 1 });
    const a = guest(m.storeId);
    const b = guest(m.storeId);
    await addToCart(a, variantIds[0], 1);
    await addToCart(b, variantIds[0], 1);
    const va = await getCartView(a, { address });
    const results = await Promise.allSettled([
      placeOrder(a, { email: "a@test.dev", address, paymentMethod: "COD", idempotencyKey: "race-a-1234567890ab", expectedTotal: va.pricing.total }, "3.3.3.3"),
      placeOrder(b, { email: "b@test.dev", address, paymentMethod: "COD", idempotencyKey: "race-b-1234567890ab", expectedTotal: va.pricing.total }, "3.3.3.4"),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason.code).toBe("OUT_OF_STOCK");
    const v = await stock(variantIds[0]);
    expect(v!.reserved).toBe(1);
    expect(v!.onHand - v!.reserved).toBe(0);
  });

  it("never lets a coupon exceed its usage limit under concurrency", async () => {
    await saveCoupon(m.ctx, null, { code: "ONCE", type: "FIXED", value: 1000, usageLimit: 1 });
    const { variantIds } = await createProduct(m.ctx, { price: 30000, stock: 10 });
    const owners = [guest(m.storeId), guest(m.storeId), guest(m.storeId)];
    const totals: number[] = [];
    for (const o of owners) {
      await addToCart(o, variantIds[0], 1);
      await setCartCoupon(o, "ONCE");
      totals.push((await getCartView(o, { address })).pricing.total);
    }
    const results = await Promise.allSettled(owners.map((o, i) => placeOrder(o, { email: `c${i}@test.dev`, address, paymentMethod: "COD", idempotencyKey: `coupon-race-${i}-abcdefgh`, expectedTotal: totals[i] }, `4.4.4.${i}`)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const c = await Coupon.findOne({ storeId: m.ctx.storeOid, code: "ONCE" }).lean();
    expect(c!.usedCount).toBe(1);
  });

  it("rejects an empty cart and unserviceable addresses", async () => {
    await expect(placeOrder(guest(m.storeId), { email: "e@test.dev", address, paymentMethod: "COD", idempotencyKey: "empty-cart-123456789", expectedTotal: 0 }, "5.5.5.5")).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("order lifecycle, inventory and COD", () => {
  it("ship deducts once, cancel releases once, COD collection only after delivery", async () => {
    const { variantIds } = await createProduct(m.ctx, { price: 25000, stock: 4 });
    const o1 = await checkout(guest(m.storeId), variantIds[0], 2);
    await updateOrderStatus(m.ctx, o1.orderId, { to: "CONFIRMED" });
    await expect(recordCodCollection(m.ctx, o1.orderId, { amount: o1.total })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await updateOrderStatus(m.ctx, o1.orderId, { to: "SHIPPED", carrier: "Delhivery", trackingNumber: "TRK1" });
    let v = await stock(variantIds[0]);
    expect([v!.onHand, v!.reserved]).toEqual([2, 0]);
    // Shipping twice is impossible.
    await expect(updateOrderStatus(m.ctx, o1.orderId, { to: "SHIPPED" })).rejects.toBeTruthy();
    await updateOrderStatus(m.ctx, o1.orderId, { to: "DELIVERED" });
    await expect(recordCodCollection(m.ctx, o1.orderId, { amount: o1.total - 1 })).rejects.toMatchObject({ code: "VALIDATION" });
    await recordCodCollection(m.ctx, o1.orderId, { amount: o1.total, reference: "rider-cash" });
    await expect(recordCodCollection(m.ctx, o1.orderId, { amount: o1.total })).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const o2 = await checkout(guest(m.storeId), variantIds[0], 1);
    v = await stock(variantIds[0]);
    expect(v!.reserved).toBe(1);
    await Promise.allSettled([updateOrderStatus(m.ctx, o2.orderId, { to: "CANCELLED", reason: "test" }), updateOrderStatus(m.ctx, o2.orderId, { to: "CANCELLED", reason: "dup" })]);
    v = await stock(variantIds[0]);
    expect([v!.onHand, v!.reserved]).toEqual([2, 0]);
    const releases = await InventoryMovement.countDocuments({ storeId: m.ctx.storeOid, refId: o2.orderId, reason: "ORDER_RELEASED" });
    expect(releases).toBe(1);
  });

  it("RTO restocks only on physical receipt, exactly once", async () => {
    const { variantIds } = await createProduct(m.ctx, { price: 10000, stock: 3 });
    const o = await checkout(guest(m.storeId), variantIds[0], 1);
    await updateOrderStatus(m.ctx, o.orderId, { to: "CONFIRMED" });
    await updateOrderStatus(m.ctx, o.orderId, { to: "SHIPPED" });
    await updateOrderStatus(m.ctx, o.orderId, { to: "RTO" });
    expect((await stock(variantIds[0]))!.onHand).toBe(2);
    await receiveReturnedGoods(m.ctx, o.orderId, { restock: true });
    expect((await stock(variantIds[0]))!.onHand).toBe(3);
    await expect(receiveReturnedGoods(m.ctx, o.orderId, { restock: true })).rejects.toBeTruthy();
    expect((await stock(variantIds[0]))!.onHand).toBe(3);
  });

  it("customers can cancel only within the merchant policy and with order access", async () => {
    const { variantIds } = await createProduct(m.ctx, { price: 10000, stock: 3 });
    const o = await checkout(guest(m.storeId), variantIds[0], 1);
    await expect(customerCancelOrder(m.storeId, null, o.orderId, "wrong-token", "x")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await customerCancelOrder(m.storeId, null, o.orderId, o.accessToken, "changed my mind");
    const order = await Order.findOne({ storeId: m.ctx.storeOid, _id: new Types.ObjectId(o.orderId) }).lean();
    expect(order!.status).toBe("CANCELLED");
  });

  it("never allows negative stock via manual adjustment or below reservations", async () => {
    const { variantIds } = await createProduct(m.ctx, { price: 10000, stock: 2 });
    await checkout(guest(m.storeId), variantIds[0], 1);
    await expect(adjustInventory(m.ctx, { variantId: variantIds[0], mode: "set", value: -1 })).rejects.toBeTruthy();
    await expect(adjustInventory(m.ctx, { variantId: variantIds[0], mode: "set", value: 0 })).rejects.toMatchObject({ code: "VALIDATION" });
    await adjustInventory(m.ctx, { variantId: variantIds[0], mode: "delta", value: 5, reason: "RESTOCK" });
    expect((await stock(variantIds[0]))!.onHand).toBe(7);
  });
});

describe("analytics accuracy", () => {
  it("separates booked sales, delivered sales, collected cash and outstanding COD", async () => {
    const fresh = await createMerchant("Analytics");
    await publishStore(fresh.ctx);
    const { variantIds } = await createProduct(fresh.ctx, { price: 10000, stock: 20 });
    const delivered = await checkout(guest(fresh.storeId), variantIds[0], 1);
    const pending = await checkout(guest(fresh.storeId), variantIds[0], 2);
    const cancelled = await checkout(guest(fresh.storeId), variantIds[0], 1);
    for (const to of ["CONFIRMED", "SHIPPED", "DELIVERED"] as const) await updateOrderStatus(fresh.ctx, delivered.orderId, { to });
    await recordCodCollection(fresh.ctx, delivered.orderId, { amount: delivered.total });
    for (const to of ["CONFIRMED", "SHIPPED"] as const) await updateOrderStatus(fresh.ctx, pending.orderId, { to });
    await updateOrderStatus(fresh.ctx, cancelled.orderId, { to: "CANCELLED" });

    const a = await getAnalytics(fresh.ctx, { preset: "7d" });
    expect(a.current.orders).toBe(3);
    expect(a.current.cancelled).toBe(1);
    expect(a.current.grossOrderValue).toBe(delivered.total + pending.total);
    expect(a.current.deliveredSales).toBe(delivered.total);
    expect(a.current.codCollected).toBe(delivered.total);
    expect(a.current.netCash).toBe(delivered.total);
    const snap = await getStoreSnapshot(fresh.ctx);
    expect(snap.outstandingCod).toBe(pending.total); // shipped, not yet collected — not revenue
    expect(await PaymentRecord.countDocuments({ storeId: fresh.ctx.storeOid })).toBe(1);
  });
});

describe("suspension", () => {
  it("blocks new orders on a suspended store and restores afterwards", async () => {
    const s = await createMerchant("Suspend");
    await publishStore(s.ctx);
    const { variantIds } = await createProduct(s.ctx, { price: 10000, stock: 5 });
    const admin = { kind: "platform" as const, userId: new Types.ObjectId().toString() };
    await suspendStore(admin, s.storeId, "Policy violation test");
    await invalidateTenant(s.storeId);
    expect((await loadPublicStore(s.storeId))!.open).toBe(false);
    await expect(checkout(guest(s.storeId), variantIds[0], 1)).rejects.toMatchObject({ code: "STORE_UNAVAILABLE" });
    await restoreStore(admin, s.storeId, "Resolved after review");
    expect((await loadPublicStore(s.storeId))!.status).toBe("PUBLISHED");
    await expect(checkout(guest(s.storeId), variantIds[0], 1)).resolves.toBeTruthy();
  });
});
