import "server-only";
import { Types, type ClientSession, type PipelineStage } from "mongoose";
import { AppError } from "@/lib/errors";
import { ProductVariant, Product, InventoryMovement, StoreSettings } from "@/models";
import { inventoryAdjustSchema } from "@/features/products/schemas";
import { assertPermission, type MerchantCtx } from "@/server/context";
import { audit } from "@/server/audit";
import { notifyMerchantInbox } from "./notification.service";

/**
 * Inventory engine.
 *   available = onHand − reserved   (never negative; enforced by conditional updates)
 *   order placed   → reserved += q            (atomic check available ≥ q)
 *   order shipped  → onHand −= q, reserved −= q   (exactly once, guarded by order.inventoryState)
 *   order cancelled→ reserved −= q
 *   return / RTO   → onHand += q only after physical receipt
 */
export type StockLine = { variantId: Types.ObjectId; productId: Types.ObjectId; qty: number };

type MovementReason = "INITIAL" | "ADJUSTMENT" | "RESTOCK" | "ORDER_RESERVED" | "ORDER_SHIPPED" | "ORDER_RELEASED" | "RETURN_RESTOCKED" | "RTO_RESTOCKED" | "IMPORT";

async function record(storeId: Types.ObjectId, l: StockLine, onHandDelta: number, reservedDelta: number, reason: MovementReason, ref: { type: string; id: string } | null, actorId: string | null, session?: ClientSession, note = "") {
  await InventoryMovement.create([{ storeId, variantId: l.variantId, productId: l.productId, onHandDelta, reservedDelta, reason, note, refType: ref?.type ?? null, refId: ref?.id ?? null, actorId }], { session });
}

export async function refreshProductAggregates(storeId: Types.ObjectId, productId: Types.ObjectId, session?: ClientSession) {
  const variants = await ProductVariant.find({ storeId, productId, active: true }).session(session ?? null).lean();
  const prices = variants.map((v) => v.price);
  await Product.updateOne(
    { _id: productId, storeId },
    {
      $set: {
        priceMin: prices.length ? Math.min(...prices) : 0,
        priceMax: prices.length ? Math.max(...prices) : 0,
        mrpMax: variants.length ? Math.max(...variants.map((v) => v.mrp || v.price)) : 0,
        totalAvailable: variants.reduce((a, v) => a + Math.max(0, v.onHand - v.reserved), 0),
        variantCount: variants.length,
      },
    },
    { session },
  );
}

/** Reserves stock for every line or throws OUT_OF_STOCK (must run inside the order transaction). */
export async function reserveStock(storeId: Types.ObjectId, lines: StockLine[], orderId: string, session: ClientSession) {
  for (const l of lines) {
    const res = await ProductVariant.updateOne(
      { _id: l.variantId, storeId, productId: l.productId, active: true, $expr: { $gte: [{ $subtract: ["$onHand", "$reserved"] }, l.qty] } },
      { $inc: { reserved: l.qty } },
      { session },
    );
    if (res.modifiedCount !== 1) throw new AppError("OUT_OF_STOCK", "Some items in your cart are no longer available in the requested quantity");
    await record(storeId, l, 0, l.qty, "ORDER_RESERVED", { type: "Order", id: orderId }, null, session);
  }
}

export async function releaseStock(storeId: Types.ObjectId, lines: StockLine[], orderId: string, actorId: string | null, session: ClientSession) {
  for (const l of lines) {
    const res = await ProductVariant.updateOne({ _id: l.variantId, storeId, reserved: { $gte: l.qty } }, { $inc: { reserved: -l.qty } }, { session });
    if (res.modifiedCount !== 1) throw new AppError("CONFLICT", "Inventory reservation mismatch; please contact support");
    await record(storeId, l, 0, -l.qty, "ORDER_RELEASED", { type: "Order", id: orderId }, actorId, session);
  }
}

export async function deductStock(storeId: Types.ObjectId, lines: StockLine[], orderId: string, actorId: string | null, session: ClientSession) {
  for (const l of lines) {
    const res = await ProductVariant.updateOne(
      { _id: l.variantId, storeId, reserved: { $gte: l.qty }, onHand: { $gte: l.qty } },
      { $inc: { reserved: -l.qty, onHand: -l.qty } },
      { session },
    );
    if (res.modifiedCount !== 1) throw new AppError("CONFLICT", "Inventory reservation mismatch; please contact support");
    await record(storeId, l, -l.qty, -l.qty, "ORDER_SHIPPED", { type: "Order", id: orderId }, actorId, session);
  }
}

export async function restockReturned(storeId: Types.ObjectId, lines: StockLine[], orderId: string, actorId: string | null, reason: "RETURN_RESTOCKED" | "RTO_RESTOCKED", session: ClientSession) {
  for (const l of lines) {
    await ProductVariant.updateOne({ _id: l.variantId, storeId }, { $inc: { onHand: l.qty } }, { session });
    await record(storeId, l, l.qty, 0, reason, { type: "Order", id: orderId }, actorId, session);
  }
}

/** Manual stock adjustment by a merchant (authorized + audited). */
export async function adjustInventory(ctx: MerchantCtx, raw: unknown) {
  assertPermission(ctx, "inventory.edit");
  const input = inventoryAdjustSchema.parse(raw);
  const v = await ProductVariant.findOne({ _id: new Types.ObjectId(input.variantId), storeId: ctx.storeOid }).lean();
  if (!v) throw new AppError("NOT_FOUND", "Variant not found");
  const target = input.mode === "set" ? input.value : v.onHand + input.value;
  if (target < 0) throw new AppError("VALIDATION", "Stock cannot be negative");
  if (target < v.reserved) throw new AppError("VALIDATION", `${v.reserved} units are reserved by open orders; stock cannot go below that`);
  const delta = target - v.onHand;
  if (delta === 0) return { onHand: v.onHand };
  // Compare-and-set on the value we read, so concurrent adjustments cannot be lost.
  const res = await ProductVariant.updateOne({ _id: v._id, storeId: ctx.storeOid, onHand: v.onHand, reserved: { $lte: target } }, { $set: { onHand: target } });
  if (res.modifiedCount !== 1) throw new AppError("CONFLICT", "Stock changed while you were editing. Refresh and try again.");
  await record(ctx.storeOid, { variantId: v._id as Types.ObjectId, productId: v.productId as Types.ObjectId, qty: 0 }, delta, 0, input.reason, null, ctx.userId, undefined, input.note);
  await refreshProductAggregates(ctx.storeOid, v.productId as Types.ObjectId);
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "inventory.adjusted", targetType: "ProductVariant", targetId: input.variantId, metadata: { from: v.onHand, to: target, note: input.note } });
  await maybeLowStock(ctx.storeOid, v._id as Types.ObjectId);
  return { onHand: target };
}

export async function maybeLowStock(storeId: Types.ObjectId, variantId: Types.ObjectId) {
  const v = await ProductVariant.findOne({ _id: variantId, storeId }).lean();
  if (!v) return;
  const available = v.onHand - v.reserved;
  if (available <= v.lowStockThreshold) {
    const settings = await StoreSettings.findOne({ storeId }).select("notifications").lean();
    if (settings?.notifications?.lowStockEmails === false) return;
    const p = await Product.findOne({ _id: v.productId, storeId }).select("name").lean();
    await notifyMerchantInbox(String(storeId), "low_stock", `Low stock: ${p?.name ?? "Product"}${v.title !== "Default" ? ` (${v.title})` : ""}`, `${available} available`, `/products/${v.productId}`);
  }
}

export async function listMovements(ctx: MerchantCtx, variantId: string) {
  assertPermission(ctx, "products.view");
  return InventoryMovement.find({ storeId: ctx.storeOid, variantId: new Types.ObjectId(variantId) }).sort({ createdAt: -1 }).limit(50).lean();
}

export async function inventoryOverview(ctx: MerchantCtx, opts: { filter?: "all" | "low" | "out"; q?: string; page?: number }) {
  assertPermission(ctx, "products.view");
  const limit = 50;
  const page = Math.max(1, opts.page ?? 1);
  const match: Record<string, unknown> = { storeId: ctx.storeOid, active: true };
  const pipeline: PipelineStage[] = [
    { $match: match },
    { $addFields: { available: { $subtract: ["$onHand", "$reserved"] } } },
  ];
  if (opts.filter === "low") pipeline.push({ $match: { $expr: { $and: [{ $gt: ["$available", 0] }, { $lte: ["$available", "$lowStockThreshold"] }] } } });
  if (opts.filter === "out") pipeline.push({ $match: { available: { $lte: 0 } } });
  pipeline.push(
    { $lookup: { from: "products", let: { pid: "$productId", sid: "$storeId" }, pipeline: [{ $match: { $expr: { $and: [{ $eq: ["$_id", "$$pid"] }, { $eq: ["$storeId", "$$sid"] }] } } }, { $project: { name: 1, images: { $slice: ["$images", 1] }, status: 1 } }], as: "product" } },
    { $unwind: "$product" },
    { $match: { "product.status": { $ne: "ARCHIVED" } } },
  );
  if (opts.q) pipeline.push({ $match: { $or: [{ "product.name": { $regex: opts.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").slice(0, 80), $options: "i" } }, { sku: opts.q.slice(0, 64) }] } });
  pipeline.push({ $sort: { available: 1, _id: 1 } }, { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], total: [{ $count: "n" }] } });
  const [res] = await ProductVariant.aggregate(pipeline);
  return { items: res.items as Array<{ _id: Types.ObjectId; productId: Types.ObjectId; title: string; sku: string | null; onHand: number; reserved: number; available: number; lowStockThreshold: number; product: { name: string; images: { url: string }[] } }>, total: (res.total[0]?.n as number) ?? 0, page };
}
