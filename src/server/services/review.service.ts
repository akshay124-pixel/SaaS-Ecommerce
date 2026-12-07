import "server-only";
import { Types } from "mongoose";
import { z } from "zod";
import { AppError, isMongoDuplicate } from "@/lib/errors";
import { invalidateTenant } from "@/lib/cache";
import { Review, Order, Product, StoreSettings, Customer } from "@/models";
import { assertPermission, oid, type MerchantCtx } from "@/server/context";

/** Only verified buyers (delivered order containing the product) may review. */
export async function submitReview(storeId: string, customerId: string, raw: unknown) {
  const input = z.object({ productId: z.string().regex(/^[a-f0-9]{24}$/), rating: z.number().int().min(1).max(5), title: z.string().trim().max(120).default(""), body: z.string().trim().max(3000).default("") }).parse(raw);
  const sid = new Types.ObjectId(storeId);
  const settings = await StoreSettings.findOne({ storeId: sid }).select("reviews").lean();
  if (settings?.reviews?.enabled === false) throw new AppError("FORBIDDEN", "Reviews are disabled for this store");
  const pid = new Types.ObjectId(input.productId);
  const order = await Order.findOne({ storeId: sid, customerId: new Types.ObjectId(customerId), status: { $in: ["DELIVERED", "RETURN_REJECTED"] }, "items.productId": pid }).select("_id").lean();
  if (!order) throw new AppError("FORBIDDEN", "You can review products you have received");
  const customer = await Customer.findOne({ storeId: sid, _id: new Types.ObjectId(customerId) }).select("name").lean();
  const autoApprove = settings?.reviews?.autoApprove === true;
  try {
    await Review.create({ storeId: sid, productId: pid, customerId: new Types.ObjectId(customerId), orderId: order._id, authorName: (customer?.name || "Customer").split(" ")[0], rating: input.rating, title: input.title, body: input.body, status: autoApprove ? "APPROVED" : "PENDING" });
  } catch (err) {
    if (isMongoDuplicate(err)) throw new AppError("CONFLICT", "You have already reviewed this product");
    throw err;
  }
  if (autoApprove) await recomputeRating(sid, pid);
}

export async function recomputeRating(storeId: Types.ObjectId, productId: Types.ObjectId) {
  const [agg] = await Review.aggregate<{ avg: number; n: number }>([
    { $match: { storeId, productId, status: "APPROVED" } },
    { $group: { _id: null, avg: { $avg: "$rating" }, n: { $sum: 1 } } },
  ]);
  await Product.updateOne({ _id: productId, storeId }, { $set: { ratingAvg: agg ? Math.round(agg.avg * 10) / 10 : 0, ratingCount: agg?.n ?? 0 } });
}

export async function listReviews(ctx: MerchantCtx, status?: string) {
  assertPermission(ctx, "store.view");
  const filter: Record<string, unknown> = { storeId: ctx.storeOid };
  if (status && ["PENDING", "APPROVED", "REJECTED"].includes(status)) filter.status = status;
  const reviews = await Review.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  const products = await Product.find({ storeId: ctx.storeOid, _id: { $in: reviews.map((r) => r.productId) } }).select("name").lean();
  const names = new Map(products.map((p) => [String(p._id), p.name]));
  return reviews.map((r) => ({ ...r, productName: names.get(String(r.productId)) ?? "Deleted product" }));
}

export async function moderateReview(ctx: MerchantCtx, id: string, status: "APPROVED" | "REJECTED") {
  assertPermission(ctx, "reviews.manage");
  const r = await Review.findOneAndUpdate({ _id: oid(id), storeId: ctx.storeOid }, { $set: { status } }, { returnDocument: "after" }).lean();
  if (!r) throw new AppError("NOT_FOUND", "Review not found");
  await recomputeRating(ctx.storeOid, r.productId as Types.ObjectId);
  await invalidateTenant(ctx.storeId);
}
