"use server";

import { z } from "zod";
import { Types } from "mongoose";
const oidOf = (v: string) => new Types.ObjectId(v);
import { merchant, merchantRead } from "./_run";
import { saveProduct, bulkSetStatus, duplicateProduct, deleteProduct, searchProductsLite } from "@/server/services/product.service";
import { saveCategory, deleteCategory, saveCollection, deleteCollection, setCollectionProducts } from "@/server/services/catalog.service";
import { adjustInventory, listMovements } from "@/server/services/inventory.service";
import { listMedia, updateMediaAlt, deleteMedia } from "@/server/services/media.service";
import { importProductsCsv } from "@/server/services/product-csv.service";
import { rateLimit } from "@/lib/security/rate-limit";
import { Product } from "@/models";

const id = z.string().regex(/^[a-f0-9]{24}$/);
const optId = id.nullable();

/* Products */
export async function saveProductAction(storeId: string, productId: string | null, input: unknown) {
  return merchant(storeId, "products.edit", (ctx) => saveProduct(ctx, optId.parse(productId), input));
}
export async function bulkProductStatusAction(storeId: string, ids: string[], status: string) {
  return merchant(storeId, "products.edit", (ctx) => bulkSetStatus(ctx, z.array(id).max(200).parse(ids), z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).parse(status)));
}
export async function duplicateProductAction(storeId: string, productId: string) {
  return merchant(storeId, "products.edit", (ctx) => duplicateProduct(ctx, id.parse(productId)));
}
export async function deleteProductAction(storeId: string, productId: string) {
  return merchant(storeId, "products.edit", (ctx) => deleteProduct(ctx, id.parse(productId)));
}
export async function searchProductsAction(storeId: string, q: string) {
  return merchantRead(storeId, "store.view", (ctx) => searchProductsLite(ctx, String(q ?? "").slice(0, 80), 30));
}
export async function importProductsCsvAction(storeId: string, text: string) {
  return merchant(storeId, "products.edit", async (ctx) => {
    await rateLimit(`csv-import:${ctx.storeId}`, 10, 3600);
    return importProductsCsv(ctx, String(text ?? ""));
  });
}

/* Categories & collections */
export async function saveCategoryAction(storeId: string, categoryId: string | null, input: unknown) {
  return merchant(storeId, "products.edit", (ctx) => saveCategory(ctx, optId.parse(categoryId), input));
}
export async function deleteCategoryAction(storeId: string, categoryId: string) {
  return merchant(storeId, "products.edit", (ctx) => deleteCategory(ctx, id.parse(categoryId)));
}
export async function saveCollectionAction(storeId: string, collectionId: string | null, input: unknown) {
  return merchant(storeId, "products.edit", (ctx) => saveCollection(ctx, optId.parse(collectionId), input));
}
export async function setCollectionProductsAction(storeId: string, collectionId: string, productIds: string[]) {
  return merchant(storeId, "products.edit", (ctx) => setCollectionProducts(ctx, id.parse(collectionId), z.array(id).max(500).parse(productIds)));
}
export async function collectionMembersAction(storeId: string, collectionId: string) {
  return merchantRead(storeId, "products.view", async (ctx) => {
    const items = await Product.find({ storeId: ctx.storeOid, collectionIds: oidOf(id.parse(collectionId)) }).sort({ name: 1 }).limit(500).select("name images priceMin status").lean();
    return items.map((p) => ({ id: String(p._id), name: p.name, image: p.images?.[0]?.url ?? null, price: p.priceMin, status: p.status }));
  });
}
export async function deleteCollectionAction(storeId: string, collectionId: string) {
  return merchant(storeId, "products.edit", (ctx) => deleteCollection(ctx, id.parse(collectionId)));
}

/* Inventory */
export async function adjustInventoryAction(storeId: string, input: unknown) {
  return merchant(storeId, "inventory.edit", (ctx) => adjustInventory(ctx, input));
}
export async function listMovementsAction(storeId: string, variantId: string) {
  return merchantRead(storeId, "products.view", async (ctx) =>
    (await listMovements(ctx, id.parse(variantId))).map((m) => ({ id: String(m._id), delta: m.onHandDelta ?? 0, reservedDelta: m.reservedDelta ?? 0, reason: m.reason, note: m.note ?? "", at: new Date(m.createdAt).toISOString() })),
  );
}

/* Media */
export async function listMediaAction(storeId: string, opts: { folder?: string; q?: string; page?: number }) {
  return merchantRead(storeId, "store.view", (ctx) => listMedia(ctx, { folder: opts?.folder, q: String(opts?.q ?? "").slice(0, 80), page: Number(opts?.page) || 1, limit: 40 }));
}
export async function updateMediaAltAction(storeId: string, mediaId: string, alt: string) {
  return merchant(storeId, "media.edit", (ctx) => updateMediaAlt(ctx, id.parse(mediaId), String(alt ?? "")));
}
export async function deleteMediaAction(storeId: string, mediaId: string) {
  return merchant(storeId, "media.edit", (ctx) => deleteMedia(ctx, id.parse(mediaId)));
}
