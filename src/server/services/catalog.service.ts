import "server-only";
import { Types } from "mongoose";
import { AppError, isMongoDuplicate } from "@/lib/errors";
import { invalidateTenant } from "@/lib/cache";
import { slugify } from "@/lib/security/slug";
import { Category, Collection, Product } from "@/models";
import { categoryInputSchema, collectionInputSchema } from "@/features/products/schemas";
import { assertPermission, oid, type MerchantCtx } from "@/server/context";
import { audit } from "@/server/audit";

/* ───────────── Categories (max depth 2: category → subcategory) ───────────── */

export async function listCategories(ctx: MerchantCtx) {
  assertPermission(ctx, "store.view");
  const cats = await Category.find({ storeId: ctx.storeOid }).sort({ sortOrder: 1, name: 1 }).lean();
  const counts = await Product.aggregate<{ _id: Types.ObjectId; n: number }>([
    { $match: { storeId: ctx.storeOid, status: { $ne: "ARCHIVED" }, categoryId: { $ne: null } } },
    { $group: { _id: "$categoryId", n: { $sum: 1 } } },
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  return cats.map((c) => ({ ...c, id: String(c._id), productCount: byId.get(String(c._id)) ?? 0 }));
}

export async function saveCategory(ctx: MerchantCtx, id: string | null, raw: unknown) {
  assertPermission(ctx, "products.edit");
  const input = categoryInputSchema.parse(raw);
  const slug = input.slug || slugify(input.name) || "category";
  let parentId: Types.ObjectId | null = null;
  if (input.parentId) {
    const parent = await Category.findOne({ _id: oid(input.parentId), storeId: ctx.storeOid }).lean();
    if (!parent) throw new AppError("VALIDATION", "Parent category not found");
    if (parent.parentId) throw new AppError("VALIDATION", "Subcategories cannot have their own subcategories");
    if (id && String(parent._id) === id) throw new AppError("VALIDATION", "A category cannot be its own parent");
    parentId = parent._id as Types.ObjectId;
  }
  if (id && parentId && (await Category.exists({ storeId: ctx.storeOid, parentId: oid(id) }))) {
    throw new AppError("VALIDATION", "This category has subcategories, so it can't become a subcategory");
  }
  const doc = { ...input, slug, parentId };
  try {
    if (id) {
      const res = await Category.updateOne({ _id: oid(id), storeId: ctx.storeOid }, { $set: doc });
      if (!res.matchedCount) throw new AppError("NOT_FOUND", "Category not found");
    } else {
      const c = await Category.create({ ...doc, storeId: ctx.storeOid });
      id = String(c._id);
    }
  } catch (err) {
    if (isMongoDuplicate(err)) throw new AppError("CONFLICT", "Another category already uses this URL", { slug: "Already in use" });
    throw err;
  }
  await invalidateTenant(ctx.storeId);
  return { id };
}

/** Deleting a category never deletes products: they become uncategorised; children move up. */
export async function deleteCategory(ctx: MerchantCtx, id: string) {
  assertPermission(ctx, "products.edit");
  const cid = oid(id);
  const res = await Category.deleteOne({ _id: cid, storeId: ctx.storeOid });
  if (!res.deletedCount) throw new AppError("NOT_FOUND", "Category not found");
  await Product.updateMany({ storeId: ctx.storeOid, categoryId: cid }, { $set: { categoryId: null } });
  await Category.updateMany({ storeId: ctx.storeOid, parentId: cid }, { $set: { parentId: null } });
  await invalidateTenant(ctx.storeId);
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "category.deleted", targetId: id });
}

/* ───────────── Collections ───────────── */

export async function listCollections(ctx: MerchantCtx) {
  assertPermission(ctx, "store.view");
  const cols = await Collection.find({ storeId: ctx.storeOid }).sort({ sortOrder: 1, name: 1 }).lean();
  const counts = await Product.aggregate<{ _id: Types.ObjectId; n: number }>([
    { $match: { storeId: ctx.storeOid, status: { $ne: "ARCHIVED" } } },
    { $unwind: "$collectionIds" },
    { $group: { _id: "$collectionIds", n: { $sum: 1 } } },
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  return cols.map((c) => ({ ...c, id: String(c._id), productCount: byId.get(String(c._id)) ?? 0 }));
}

export async function saveCollection(ctx: MerchantCtx, id: string | null, raw: unknown) {
  assertPermission(ctx, "products.edit");
  const input = collectionInputSchema.parse(raw);
  if (input.type === "AUTOMATED" && !input.rules.length) throw new AppError("VALIDATION", "Add at least one rule for an automated collection");
  const slug = input.slug || slugify(input.name) || "collection";
  try {
    if (id) {
      const res = await Collection.updateOne({ _id: oid(id), storeId: ctx.storeOid }, { $set: { ...input, slug } });
      if (!res.matchedCount) throw new AppError("NOT_FOUND", "Collection not found");
    } else {
      const c = await Collection.create({ ...input, slug, storeId: ctx.storeOid });
      id = String(c._id);
    }
  } catch (err) {
    if (isMongoDuplicate(err)) throw new AppError("CONFLICT", "Another collection already uses this URL", { slug: "Already in use" });
    throw err;
  }
  await invalidateTenant(ctx.storeId);
  return { id };
}

/** Replaces the manual product membership of a collection. */
export async function setCollectionProducts(ctx: MerchantCtx, id: string, productIds: string[]) {
  assertPermission(ctx, "products.edit");
  const cid = oid(id);
  const col = await Collection.findOne({ _id: cid, storeId: ctx.storeOid }).lean();
  if (!col) throw new AppError("NOT_FOUND", "Collection not found");
  if (col.type !== "MANUAL") throw new AppError("BAD_REQUEST", "Automated collections are filled by their rules");
  const ids = [...new Set(productIds)].slice(0, 500).map(oid);
  await Product.updateMany({ storeId: ctx.storeOid, collectionIds: cid, _id: { $nin: ids } }, { $pull: { collectionIds: cid } });
  if (ids.length) await Product.updateMany({ storeId: ctx.storeOid, _id: { $in: ids } }, { $addToSet: { collectionIds: cid } });
  await invalidateTenant(ctx.storeId);
}

/** Removing a collection only unlinks products; products are never deleted. */
export async function deleteCollection(ctx: MerchantCtx, id: string) {
  assertPermission(ctx, "products.edit");
  const cid = oid(id);
  const res = await Collection.deleteOne({ _id: cid, storeId: ctx.storeOid });
  if (!res.deletedCount) throw new AppError("NOT_FOUND", "Collection not found");
  await Product.updateMany({ storeId: ctx.storeOid, collectionIds: cid }, { $pull: { collectionIds: cid } });
  await invalidateTenant(ctx.storeId);
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "collection.deleted", targetId: id });
}

/** Mongo filter selecting the products of a collection (manual membership or automated rules). */
export function collectionProductFilter(col: { _id: unknown; type: string; rules?: { field: string; value: string }[] | null }, storeId: Types.ObjectId): Record<string, unknown> {
  if (col.type !== "AUTOMATED") return { storeId, status: "ACTIVE", collectionIds: col._id };
  const and: Record<string, unknown>[] = [];
  for (const r of col.rules ?? []) {
    if (r.field === "tag") and.push({ tags: r.value.toLowerCase() });
    else if (r.field === "vendor") and.push({ vendor: r.value });
    else if (r.field === "category" && /^[a-f0-9]{24}$/.test(r.value)) and.push({ categoryId: new Types.ObjectId(r.value) });
    else if (r.field === "price_below" && /^\d+$/.test(r.value)) and.push({ priceMin: { $lte: Number(r.value) * 100 } });
    else if (r.field === "price_above" && /^\d+$/.test(r.value)) and.push({ priceMin: { $gte: Number(r.value) * 100 } });
  }
  return { storeId, status: "ACTIVE", ...(and.length ? { $and: and } : { _id: null }) };
}
