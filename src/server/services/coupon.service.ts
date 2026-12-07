import "server-only";
import { Types } from "mongoose";
import { z } from "zod";
import { AppError, isMongoDuplicate } from "@/lib/errors";
import { Coupon, CouponRedemption, Product, Collection } from "@/models";
import { assertPermission, oid, type MerchantCtx } from "@/server/context";
import { audit } from "@/server/audit";

export const couponInputSchema = z
  .object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, "Use 3–30 letters, numbers, - or _"),
    description: z.string().trim().max(200).default(""),
    type: z.enum(["PERCENT", "FIXED"]),
    value: z.number().int().min(1),
    minSubtotal: z.number().int().min(0).default(0),
    maxDiscount: z.number().int().min(0).nullable().default(null),
    startsAt: z.coerce.date().nullable().default(null),
    endsAt: z.coerce.date().nullable().default(null),
    usageLimit: z.number().int().min(1).nullable().default(null),
    perCustomerLimit: z.number().int().min(1).nullable().default(null),
    productIds: z.array(z.string().regex(/^[a-f0-9]{24}$/)).max(200).default([]),
    collectionIds: z.array(z.string().regex(/^[a-f0-9]{24}$/)).max(50).default([]),
    firstOrderOnly: z.boolean().default(false),
    active: z.boolean().default(true),
  })
  .superRefine((c, ctx) => {
    if (c.type === "PERCENT" && c.value > 10000) ctx.addIssue({ code: "custom", path: ["value"], message: "Percentage cannot exceed 100%" });
    if (c.startsAt && c.endsAt && c.endsAt <= c.startsAt) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "End date must be after the start date" });
  });

export async function listCoupons(ctx: MerchantCtx) {
  assertPermission(ctx, "store.view");
  return Coupon.find({ storeId: ctx.storeOid }).sort({ createdAt: -1 }).lean();
}

export async function saveCoupon(ctx: MerchantCtx, id: string | null, raw: unknown) {
  assertPermission(ctx, "discounts.edit");
  const input = couponInputSchema.parse(raw);
  const productIds = input.productIds.map(oid);
  const collectionIds = input.collectionIds.map(oid);
  if (productIds.length && (await Product.countDocuments({ storeId: ctx.storeOid, _id: { $in: productIds } })) !== productIds.length) throw new AppError("VALIDATION", "Some products were not found");
  if (collectionIds.length && (await Collection.countDocuments({ storeId: ctx.storeOid, _id: { $in: collectionIds } })) !== collectionIds.length) throw new AppError("VALIDATION", "Some collections were not found");
  const doc = { ...input, productIds, collectionIds };
  try {
    if (id) {
      const res = await Coupon.updateOne({ _id: oid(id), storeId: ctx.storeOid }, { $set: doc });
      if (!res.matchedCount) throw new AppError("NOT_FOUND", "Discount not found");
    } else {
      const c = await Coupon.create({ ...doc, storeId: ctx.storeOid });
      id = String(c._id);
    }
  } catch (err) {
    if (isMongoDuplicate(err)) throw new AppError("CONFLICT", "A discount with this code already exists", { code: "Already exists" });
    throw err;
  }
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "coupon.saved", targetId: id });
  return { id };
}

export async function deleteCoupon(ctx: MerchantCtx, id: string) {
  assertPermission(ctx, "discounts.edit");
  const cid = oid(id);
  // Coupons with redemptions are deactivated (history preserved), others removed.
  if (await CouponRedemption.exists({ storeId: ctx.storeOid, couponId: cid })) {
    await Coupon.updateOne({ _id: cid, storeId: ctx.storeOid }, { $set: { active: false } });
    return { deactivated: true };
  }
  await Coupon.deleteOne({ _id: cid, storeId: ctx.storeOid });
  return { deactivated: false };
}

export async function couponPerformance(ctx: MerchantCtx) {
  assertPermission(ctx, "analytics.view");
  return CouponRedemption.aggregate<{ _id: Types.ObjectId; uses: number; discount: number }>([
    { $match: { storeId: ctx.storeOid, voidedAt: null } },
    { $group: { _id: "$couponId", uses: { $sum: 1 }, discount: { $sum: "$amount" } } },
  ]);
}
