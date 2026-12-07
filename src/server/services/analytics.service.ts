import "server-only";
import { Types, type PipelineStage } from "mongoose";
import { Order, PaymentRecord, Customer, Product, ProductVariant, Category, Store, CouponRedemption, Coupon } from "@/models";
import { assertPermission, type MerchantCtx } from "@/server/context";
import { resolveRange, pctChange, addDays } from "@/features/analytics/time";
import { toCsv } from "@/lib/security/csv";
import { toMajorString } from "@/lib/money";
import { audit } from "@/server/audit";

/**
 * Metric definitions (also in docs/ARCHITECTURE.md → Analytics):
 * - Orders: orders placed in range (any status).
 * - Gross order value (booked): Σ total of orders placed in range, excluding CANCELLED.
 * - Delivered sales: Σ total of orders whose deliveredAt falls in range.
 * - COD collected: Σ COLLECTION payment records in range (actual cash recorded).
 * - Refunds: Σ REFUND payment records in range.  Net cash = collected − refunds.
 * - Outstanding COD (point in time): Σ total of shipped / out-for-delivery / delivered orders
 *   whose payment is still PENDING or FAILED.
 * - AOV: gross order value ÷ non-cancelled orders placed in range.
 * - Cancellation rate: cancelled ÷ placed (in range). Return rate: return-flow orders ÷ delivered.
 * Pending COD is never counted as revenue.
 */
const OPEN = ["PLACED", "CONFIRMED", "PROCESSING", "PACKED"];
const RETURN_FLOW = ["RETURN_REQUESTED", "RETURN_APPROVED", "RETURN_REJECTED", "RETURNED"];

async function periodTotals(storeId: Types.ObjectId, start: Date, end: Date) {
  const [placed] = await Order.aggregate<{ orders: number; cancelled: number; gov: number; nonCancelled: number; returns: number }>([
    { $match: { storeId, placedAt: { $gte: start, $lt: end } } },
    {
      $group: {
        _id: null,
        orders: { $sum: 1 },
        cancelled: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] } },
        nonCancelled: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 0, 1] } },
        gov: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 0, "$total"] } },
        returns: { $sum: { $cond: [{ $in: ["$status", RETURN_FLOW] }, 1, 0] } },
      },
    },
  ]);
  const [delivered] = await Order.aggregate<{ n: number; sales: number }>([
    { $match: { storeId, "fulfillment.deliveredAt": { $gte: start, $lt: end } } },
    { $group: { _id: null, n: { $sum: 1 }, sales: { $sum: "$total" } } },
  ]);
  const pays = await PaymentRecord.aggregate<{ _id: string; amount: number }>([
    { $match: { storeId, occurredAt: { $gte: start, $lt: end } } },
    { $group: { _id: "$kind", amount: { $sum: "$amount" } } },
  ]);
  const collected = pays.find((p) => p._id === "COLLECTION")?.amount ?? 0;
  const refunds = pays.find((p) => p._id === "REFUND")?.amount ?? 0;
  const newCustomers = await Customer.countDocuments({ storeId, createdAt: { $gte: start, $lt: end } });
  const p = placed ?? { orders: 0, cancelled: 0, gov: 0, nonCancelled: 0, returns: 0 };
  return {
    orders: p.orders,
    cancelled: p.cancelled,
    grossOrderValue: p.gov,
    aov: p.nonCancelled ? Math.round(p.gov / p.nonCancelled) : 0,
    delivered: delivered?.n ?? 0,
    deliveredSales: delivered?.sales ?? 0,
    codCollected: collected,
    refunds,
    netCash: collected - refunds,
    newCustomers,
    cancellationRate: p.orders ? Math.round((p.cancelled / p.orders) * 1000) / 10 : 0,
    returnRate: delivered?.n ? Math.round((p.returns / delivered.n) * 1000) / 10 : 0,
  };
}

export async function getAnalytics(ctx: MerchantCtx, input: { preset?: string; from?: string; to?: string }) {
  assertPermission(ctx, "analytics.view");
  const store = await Store.findById(ctx.storeOid).select("timezone").lean();
  const tz = store?.timezone ?? "Asia/Kolkata";
  const r = resolveRange(input, tz);
  const sid = ctx.storeOid;

  const [current, previous] = await Promise.all([periodTotals(sid, r.start, r.end), periodTotals(sid, r.prev.start, r.prev.end)]);
  const compare = Object.fromEntries(Object.keys(current).map((k) => [k, pctChange(current[k as keyof typeof current], previous[k as keyof typeof previous])])) as Record<keyof typeof current, number | null>;

  const unit = r.granularity;
  const series = await Order.aggregate<{ _id: Date; orders: number; gov: number }>([
    { $match: { storeId: sid, placedAt: { $gte: r.start, $lt: r.end } } },
    { $group: { _id: { $dateTrunc: { date: "$placedAt", unit, timezone: tz, startOfWeek: "monday" } }, orders: { $sum: 1 }, gov: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 0, "$total"] } } } },
    { $sort: { _id: 1 } },
  ]);
  const fmtDay = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const byKey = new Map(series.map((s) => [fmtDay.format(s._id), s]));
  const points: { date: string; orders: number; sales: number }[] = [];
  if (unit === "day") {
    for (let d = r.from; d <= r.to; d = addDays(d, 1)) {
      const s = byKey.get(d);
      points.push({ date: d, orders: s?.orders ?? 0, sales: s?.gov ?? 0 });
    }
  } else {
    for (const s of series) points.push({ date: fmtDay.format(s._id), orders: s.orders, sales: s.gov });
  }

  const itemsBase: PipelineStage[] = [{ $match: { storeId: sid, placedAt: { $gte: r.start, $lt: r.end }, status: { $ne: "CANCELLED" } } }, { $unwind: "$items" }];
  const [topProducts, byCategory, byState, byCity, statusMix, couponPerf] = await Promise.all([
    Order.aggregate<{ _id: Types.ObjectId; name: string; qty: number; revenue: number }>([
      ...itemsBase,
      { $group: { _id: "$items.productId", name: { $first: "$items.name" }, qty: { $sum: "$items.qty" }, revenue: { $sum: { $subtract: ["$items.lineTotal", "$items.lineDiscount"] } } } },
      { $sort: { revenue: -1 } },
      { $limit: 10 },
    ]),
    Order.aggregate<{ _id: Types.ObjectId | null; revenue: number; qty: number }>([
      ...itemsBase,
      { $group: { _id: "$items.categoryId", revenue: { $sum: { $subtract: ["$items.lineTotal", "$items.lineDiscount"] } }, qty: { $sum: "$items.qty" } } },
      { $sort: { revenue: -1 } },
      { $limit: 10 },
    ]),
    Order.aggregate<{ _id: string; orders: number; revenue: number }>([
      { $match: { storeId: sid, placedAt: { $gte: r.start, $lt: r.end }, status: { $ne: "CANCELLED" } } },
      { $group: { _id: "$shippingAddress.state", orders: { $sum: 1 }, revenue: { $sum: "$total" } } },
      { $sort: { revenue: -1 } },
      { $limit: 10 },
    ]),
    Order.aggregate<{ _id: string; orders: number; revenue: number }>([
      { $match: { storeId: sid, placedAt: { $gte: r.start, $lt: r.end }, status: { $ne: "CANCELLED" } } },
      { $group: { _id: "$shippingAddress.city", orders: { $sum: 1 }, revenue: { $sum: "$total" } } },
      { $sort: { revenue: -1 } },
      { $limit: 10 },
    ]),
    Order.aggregate<{ _id: string; n: number }>([{ $match: { storeId: sid, placedAt: { $gte: r.start, $lt: r.end } } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    CouponRedemption.aggregate<{ _id: Types.ObjectId; uses: number; discount: number }>([
      { $match: { storeId: sid, voidedAt: null, createdAt: { $gte: r.start, $lt: r.end } } },
      { $group: { _id: "$couponId", uses: { $sum: 1 }, discount: { $sum: "$amount" } } },
      { $sort: { uses: -1 } },
      { $limit: 10 },
    ]),
  ]);
  const cats = await Category.find({ storeId: sid, _id: { $in: byCategory.map((c) => c._id).filter(Boolean) } }).select("name").lean();
  const catName = new Map(cats.map((c) => [String(c._id), c.name]));
  const coupons = await Coupon.find({ storeId: sid, _id: { $in: couponPerf.map((c) => c._id) } }).select("code").lean();
  const couponCode = new Map(coupons.map((c) => [String(c._id), c.code]));

  return {
    range: { from: r.from, to: r.to, days: r.days, granularity: unit, prevFrom: r.prev.from, prevTo: r.prev.to, timezone: tz },
    current,
    previous,
    compare,
    series: points,
    topProducts: topProducts.map((t) => ({ id: String(t._id), name: t.name, qty: t.qty, revenue: t.revenue })),
    byCategory: byCategory.map((c) => ({ name: c._id ? catName.get(String(c._id)) ?? "Deleted category" : "Uncategorised", revenue: c.revenue, qty: c.qty })),
    byState: byState.map((s) => ({ name: s._id || "Unknown", orders: s.orders, revenue: s.revenue })),
    byCity: byCity.map((s) => ({ name: s._id || "Unknown", orders: s.orders, revenue: s.revenue })),
    statusMix: statusMix.map((s) => ({ status: s._id, count: s.n })),
    coupons: couponPerf.map((c) => ({ code: couponCode.get(String(c._id)) ?? "Deleted", uses: c.uses, discount: c.discount })),
  };
}

/** Point-in-time operational snapshot for the dashboard overview. */
export async function getStoreSnapshot(ctx: MerchantCtx) {
  assertPermission(ctx, "store.view");
  const sid = ctx.storeOid;
  const [pending, returnRequests, outstanding, customers, repeat, activeProducts, stock] = await Promise.all([
    Order.countDocuments({ storeId: sid, status: { $in: OPEN } }),
    Order.countDocuments({ storeId: sid, status: "RETURN_REQUESTED" }),
    Order.aggregate<{ amount: number; n: number }>([
      { $match: { storeId: sid, status: { $in: ["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"] }, paymentStatus: { $in: ["PENDING", "FAILED"] } } },
      { $group: { _id: null, amount: { $sum: "$total" }, n: { $sum: 1 } } },
    ]),
    Customer.countDocuments({ storeId: sid }),
    Customer.countDocuments({ storeId: sid, ordersCount: { $gte: 2 } }),
    Product.countDocuments({ storeId: sid, status: "ACTIVE" }),
    ProductVariant.aggregate<{ low: number; out: number }>([
      { $match: { storeId: sid, active: true } },
      { $project: { available: { $subtract: ["$onHand", "$reserved"] }, lowStockThreshold: 1 } },
      { $group: { _id: null, out: { $sum: { $cond: [{ $lte: ["$available", 0] }, 1, 0] } }, low: { $sum: { $cond: [{ $and: [{ $gt: ["$available", 0] }, { $lte: ["$available", "$lowStockThreshold"] }] }, 1, 0] } } } },
    ]),
  ]);
  return {
    pendingOrders: pending,
    returnRequests,
    outstandingCod: outstanding[0]?.amount ?? 0,
    outstandingCodOrders: outstanding[0]?.n ?? 0,
    totalCustomers: customers,
    repeatCustomers: repeat,
    activeProducts,
    lowStockVariants: stock[0]?.low ?? 0,
    outOfStockVariants: stock[0]?.out ?? 0,
  };
}

export async function exportAnalyticsCsv(ctx: MerchantCtx, input: { preset?: string; from?: string; to?: string }) {
  assertPermission(ctx, "exports");
  const a = await getAnalytics(ctx, input);
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "export.analytics" });
  return toCsv(["Period start", "Orders", "Gross order value (INR)"], a.series.map((p) => [p.date, p.orders, toMajorString(p.sales)]));
}
