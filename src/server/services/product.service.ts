import "server-only";
import { Types } from "mongoose";
import { withTransaction } from "@/lib/db/connect";
import { AppError, isMongoDuplicate } from "@/lib/errors";
import { invalidateTenant } from "@/lib/cache";
import { slugify } from "@/lib/security/slug";
import { sanitizeRichText } from "@/lib/security/sanitize";
import { Product, ProductVariant, Category, Collection, Order, InventoryMovement, MediaAsset } from "@/models";
import { productInputSchema, type ProductInput } from "@/features/products/schemas";
import { generateCombinations, normalizeOptions, optionKey, variantTitle } from "@/features/products/variants";
import { assertPermission, oid, type MerchantCtx } from "@/server/context";
import { audit } from "@/server/audit";
import { reserveQuota, releaseQuota, assertCanOperate } from "./entitlement.service";
import { refreshProductAggregates } from "./inventory.service";
import { escapeRegex } from "./media.service";

async function uniqueProductSlug(storeId: Types.ObjectId, base: string, excludeId?: Types.ObjectId) {
  const root = slugify(base) || "product";
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? root : `${root}-${i + 1}`;
    const clash = await Product.exists({ storeId, slug: candidate, ...(excludeId ? { _id: { $ne: excludeId } } : {}) });
    if (!clash) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
}

/** Validates references (category, collections, images) all belong to this store. */
async function assertRefs(ctx: MerchantCtx, input: ProductInput) {
  if (input.categoryId && !(await Category.exists({ _id: oid(input.categoryId), storeId: ctx.storeOid }))) throw new AppError("VALIDATION", "Category not found", { categoryId: "Category not found" });
  if (input.collectionIds.length) {
    const n = await Collection.countDocuments({ _id: { $in: input.collectionIds.map(oid) }, storeId: ctx.storeOid, type: "MANUAL" });
    if (n !== new Set(input.collectionIds).size) throw new AppError("VALIDATION", "One or more collections were not found");
  }
  const assetIds = input.images.map((i) => i.assetId).filter(Boolean) as string[];
  if (assetIds.length) {
    const n = await MediaAsset.countDocuments({ _id: { $in: assetIds.map(oid) }, storeId: ctx.storeOid });
    if (n !== new Set(assetIds).size) throw new AppError("FORBIDDEN", "One or more images do not belong to this store");
  }
}

function planVariants(input: ProductInput) {
  const options = normalizeOptions(input.options);
  let combos: string[][];
  try {
    combos = generateCombinations(options);
  } catch (e) {
    throw new AppError("VALIDATION", (e as Error).message);
  }
  const allowed = new Map(combos.map((c) => [optionKey(c), c]));
  const seen = new Set<string>();
  const variants = input.variants.map((v) => {
    const key = optionKey(v.optionValues);
    if (!allowed.has(key)) throw new AppError("VALIDATION", `Variant "${variantTitle(v.optionValues)}" does not match the product options`);
    if (seen.has(key)) throw new AppError("VALIDATION", `Duplicate variant "${variantTitle(v.optionValues)}"`);
    seen.add(key);
    return { ...v, optionValues: allowed.get(key)!, key };
  });
  const skus = variants.map((v) => v.sku).filter(Boolean);
  if (new Set(skus).size !== skus.length) throw new AppError("VALIDATION", "Each variant needs a unique SKU");
  return { options, variants };
}

export async function saveProduct(ctx: MerchantCtx, productId: string | null, raw: unknown) {
  assertPermission(ctx, "products.edit");
  await assertCanOperate(ctx.storeId);
  const input = productInputSchema.parse(raw);
  await assertRefs(ctx, input);
  const { options, variants } = planVariants(input);
  const existingId = productId ? oid(productId) : null;
  const slug = input.slug ? input.slug : await uniqueProductSlug(ctx.storeOid, input.name, existingId ?? undefined);

  try {
    const id = await withTransaction(async (session) => {
      const doc = {
        name: input.name,
        slug,
        description: sanitizeRichText(input.description),
        shortDescription: input.shortDescription,
        categoryId: input.categoryId ? oid(input.categoryId) : null,
        collectionIds: input.collectionIds.map(oid),
        vendor: input.vendor,
        tags: [...new Set(input.tags)],
        status: input.status,
        images: input.images.map((i) => ({ ...i, assetId: i.assetId ? oid(i.assetId) : null })),
        options,
        attributes: input.attributes,
        taxRateBp: input.taxRateBp,
        weightGrams: input.weightGrams,
        dimensionsCm: input.dimensionsCm,
        seo: input.seo,
      };
      let pid: Types.ObjectId;
      if (existingId) {
        const prev = await Product.findOneAndUpdate({ _id: existingId, storeId: ctx.storeOid }, { $set: doc }, { session });
        if (!prev) throw new AppError("NOT_FOUND", "Product not found");
        if (input.status === "ACTIVE" && !prev.publishedAt) await Product.updateOne({ _id: existingId, storeId: ctx.storeOid }, { $set: { publishedAt: new Date() } }, { session });
        pid = existingId;
      } else {
        await reserveQuota(ctx.storeId, "products", 1, session);
        const [created] = await Product.create([{ ...doc, storeId: ctx.storeOid, publishedAt: input.status === "ACTIVE" ? new Date() : null }], { session });
        pid = created._id as Types.ObjectId;
      }

      const current = await ProductVariant.find({ storeId: ctx.storeOid, productId: pid }).session(session).lean();
      const byKey = new Map(current.map((v) => [v.optionKey, v]));
      for (const [position, v] of variants.entries()) {
        const fields = { optionValues: v.optionValues, title: variantTitle(v.optionValues), sku: v.sku || null, barcode: v.barcode, price: v.price, mrp: v.mrp, costPrice: v.costPrice, weightGrams: v.weightGrams, lowStockThreshold: v.lowStockThreshold, image: v.image, active: v.active, position };
        const existing = byKey.get(v.key);
        if (existing) {
          await ProductVariant.updateOne({ _id: existing._id, storeId: ctx.storeOid }, { $set: fields }, { session });
          byKey.delete(v.key);
        } else {
          const [nv] = await ProductVariant.create([{ ...fields, storeId: ctx.storeOid, productId: pid, optionKey: v.key, onHand: v.initialStock, reserved: 0 }], { session });
          if (v.initialStock > 0) {
            await InventoryMovement.create([{ storeId: ctx.storeOid, variantId: nv._id, productId: pid, onHandDelta: v.initialStock, reason: "INITIAL", actorId: ctx.userId }], { session });
          }
        }
      }
      // Combinations no longer offered are deactivated (kept for order history / reservations).
      for (const stale of byKey.values()) {
        await ProductVariant.updateOne({ _id: stale._id, storeId: ctx.storeOid }, { $set: { active: false, position: 999 } }, { session });
      }
      await refreshProductAggregates(ctx.storeOid, pid, session);
      await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: existingId ? "product.updated" : "product.created", targetType: "Product", targetId: String(pid) }, session);
      return String(pid);
    });
    await invalidateTenant(ctx.storeId);
    return { id };
  } catch (err) {
    if (isMongoDuplicate(err)) {
      const msg = String((err as { message?: string }).message ?? "");
      if (msg.includes("sku")) throw new AppError("CONFLICT", "A variant with this SKU already exists in your store");
      throw new AppError("CONFLICT", "A product with this URL already exists", { slug: "A product with this URL already exists" });
    }
    throw err;
  }
}

export type ProductListQuery = { q?: string; status?: string; categoryId?: string; collectionId?: string; stock?: "low" | "out"; page?: number; sort?: string };

export async function listProducts(ctx: MerchantCtx, query: ProductListQuery) {
  assertPermission(ctx, "products.view");
  const limit = 25;
  const page = Math.max(1, Number(query.page) || 1);
  const filter: Record<string, unknown> = { storeId: ctx.storeOid };
  if (query.status && ["DRAFT", "ACTIVE", "ARCHIVED"].includes(query.status)) filter.status = query.status;
  else filter.status = { $ne: "ARCHIVED" };
  if (query.categoryId && /^[a-f0-9]{24}$/.test(query.categoryId)) filter.categoryId = oid(query.categoryId);
  if (query.collectionId && /^[a-f0-9]{24}$/.test(query.collectionId)) filter.collectionIds = oid(query.collectionId);
  if (query.stock === "out") filter.totalAvailable = { $lte: 0 };
  if (query.q) filter.$or = [{ name: { $regex: escapeRegex(query.q), $options: "i" } }, { tags: query.q.toLowerCase() }, { vendor: { $regex: escapeRegex(query.q), $options: "i" } }];
  const sorts: Record<string, Record<string, 1 | -1>> = { newest: { createdAt: -1 }, oldest: { createdAt: 1 }, name: { name: 1 }, price_asc: { priceMin: 1 }, price_desc: { priceMin: -1 }, stock: { totalAvailable: 1 } };
  const sort = sorts[query.sort ?? "newest"] ?? sorts.newest;
  const [items, total] = await Promise.all([
    Product.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).select("name slug status images priceMin priceMax totalAvailable variantCount categoryId createdAt salesCount").lean(),
    Product.countDocuments(filter),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

export async function getProductForEdit(ctx: MerchantCtx, id: string) {
  assertPermission(ctx, "products.view");
  const product = await Product.findOne({ _id: oid(id), storeId: ctx.storeOid }).lean();
  if (!product) throw new AppError("NOT_FOUND", "Product not found");
  const variants = await ProductVariant.find({ storeId: ctx.storeOid, productId: product._id, active: true }).sort({ position: 1 }).lean();
  return { product, variants };
}

export async function bulkSetStatus(ctx: MerchantCtx, ids: string[], status: "DRAFT" | "ACTIVE" | "ARCHIVED") {
  assertPermission(ctx, "products.edit");
  if (!["DRAFT", "ACTIVE", "ARCHIVED"].includes(status)) throw new AppError("BAD_REQUEST", "Invalid status");
  const oids = ids.slice(0, 200).map(oid);
  const res = await Product.updateMany({ storeId: ctx.storeOid, _id: { $in: oids } }, { $set: { status } });
  if (status === "ACTIVE") await Product.updateMany({ storeId: ctx.storeOid, _id: { $in: oids }, publishedAt: null }, { $set: { publishedAt: new Date() } });
  await invalidateTenant(ctx.storeId);
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "product.bulk_status", metadata: { count: res.modifiedCount, status } });
  return { updated: res.modifiedCount };
}

export async function duplicateProduct(ctx: MerchantCtx, id: string) {
  const { product, variants } = await getProductForEdit(ctx, id);
  return saveProduct(ctx, null, {
    name: `${product.name} (copy)`,
    slug: "",
    description: product.description,
    shortDescription: product.shortDescription,
    categoryId: product.categoryId ? String(product.categoryId) : null,
    collectionIds: (product.collectionIds ?? []).map(String),
    vendor: product.vendor,
    tags: product.tags,
    status: "DRAFT",
    images: product.images.map((i: { url: string; assetId?: unknown; alt?: string | null }) => ({ url: i.url, assetId: i.assetId ? String(i.assetId) : null, alt: i.alt ?? "" })),
    options: product.options,
    attributes: product.attributes,
    taxRateBp: product.taxRateBp,
    weightGrams: product.weightGrams,
    dimensionsCm: product.dimensionsCm ?? null,
    seo: product.seo ?? { title: "", description: "" },
    variants: variants.map((v) => ({ optionValues: v.optionValues, sku: "", barcode: "", price: v.price, mrp: v.mrp, costPrice: v.costPrice, weightGrams: v.weightGrams, initialStock: 0, lowStockThreshold: v.lowStockThreshold, image: v.image ?? null, active: true })),
  });
}

/** Hard delete only when no order references the product; otherwise archive. */
export async function deleteProduct(ctx: MerchantCtx, id: string) {
  assertPermission(ctx, "products.edit");
  const pid = oid(id);
  const hasOrders = await Order.exists({ storeId: ctx.storeOid, "items.productId": pid });
  if (hasOrders) {
    await Product.updateOne({ _id: pid, storeId: ctx.storeOid }, { $set: { status: "ARCHIVED" } });
    await invalidateTenant(ctx.storeId);
    return { archived: true };
  }
  const reserved = await ProductVariant.exists({ storeId: ctx.storeOid, productId: pid, reserved: { $gt: 0 } });
  if (reserved) throw new AppError("CONFLICT", "This product has reserved stock for open orders");
  await withTransaction(async (session) => {
    const res = await Product.deleteOne({ _id: pid, storeId: ctx.storeOid }, { session });
    if (!res.deletedCount) throw new AppError("NOT_FOUND", "Product not found");
    await ProductVariant.deleteMany({ storeId: ctx.storeOid, productId: pid }, { session });
    await releaseQuota(ctx.storeId, "products", 1, session);
    await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "product.deleted", targetType: "Product", targetId: id }, session);
  });
  await invalidateTenant(ctx.storeId);
  return { archived: false };
}

/** Compact catalogue search for pickers (builder, coupons). */
export async function searchProductsLite(ctx: MerchantCtx, q: string, limit = 20) {
  assertPermission(ctx, "store.view");
  const filter: Record<string, unknown> = { storeId: ctx.storeOid, status: { $ne: "ARCHIVED" } };
  if (q) filter.name = { $regex: escapeRegex(q), $options: "i" };
  const items = await Product.find(filter).sort({ createdAt: -1 }).limit(Math.min(limit, 50)).select("name images priceMin status").lean();
  return items.map((p) => ({ id: String(p._id), name: p.name, image: p.images?.[0]?.url ?? null, price: p.priceMin, status: p.status }));
}
