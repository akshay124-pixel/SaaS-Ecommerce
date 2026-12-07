import "server-only";
import { Types } from "mongoose";
import { AppError, toErrorPayload } from "@/lib/errors";
import { parseCsv, toCsv } from "@/lib/security/csv";
import { parseMajor, toMajorString } from "@/lib/money";
import { slugify } from "@/lib/security/slug";
import { textToHtml } from "@/lib/security/sanitize";
import { Product, ProductVariant, Category } from "@/models";
import { isAllowedImageUrl } from "@/features/builder/fields";
import { assertPermission, type MerchantCtx } from "@/server/context";
import { assertFeature } from "./entitlement.service";
import { saveProduct } from "./product.service";
import { audit } from "@/server/audit";

export const PRODUCT_CSV_HEADERS = [
  "handle", "name", "status", "category", "vendor", "tags", "description",
  "option1_name", "option1_value", "option2_name", "option2_value", "option3_name", "option3_value",
  "sku", "price", "mrp", "cost", "stock", "image_url",
];

export async function exportProductsCsv(ctx: MerchantCtx): Promise<string> {
  assertPermission(ctx, "exports");
  const [products, cats] = await Promise.all([
    Product.find({ storeId: ctx.storeOid, status: { $ne: "ARCHIVED" } }).sort({ createdAt: 1 }).limit(10000).lean(),
    Category.find({ storeId: ctx.storeOid }).select("name").lean(),
  ]);
  const catName = new Map(cats.map((c) => [String(c._id), c.name]));
  const variants = await ProductVariant.find({ storeId: ctx.storeOid, active: true, productId: { $in: products.map((p) => p._id) } }).sort({ position: 1 }).lean();
  const byProduct = new Map<string, typeof variants>();
  for (const v of variants) {
    const k = String(v.productId);
    byProduct.set(k, [...(byProduct.get(k) ?? []), v]);
  }
  const rows: unknown[][] = [];
  for (const p of products) {
    for (const [i, v] of (byProduct.get(String(p._id)) ?? []).entries()) {
      const opt = (n: number) => [p.options[n]?.name ?? "", v.optionValues[n] ?? ""];
      rows.push([
        p.slug, i === 0 ? p.name : "", i === 0 ? p.status : "", i === 0 ? (p.categoryId ? catName.get(String(p.categoryId)) ?? "" : "") : "",
        i === 0 ? p.vendor : "", i === 0 ? p.tags.join("|") : "", i === 0 ? p.shortDescription : "",
        ...opt(0), ...opt(1), ...opt(2),
        v.sku ?? "", toMajorString(v.price), v.mrp ? toMajorString(v.mrp) : "", v.costPrice ? toMajorString(v.costPrice) : "", v.onHand, i === 0 ? p.images[0]?.url ?? "" : "",
      ]);
    }
  }
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "export.products", metadata: { rows: rows.length } });
  return toCsv(PRODUCT_CSV_HEADERS, rows);
}

export type ImportResult = { created: number; updated: number; errors: { row: number; message: string }[] };

/**
 * Imports products grouped by `handle`. New variants receive the `stock` value; stock of
 * existing variants is NOT overwritten by import (use inventory adjustments, which are audited).
 */
export async function importProductsCsv(ctx: MerchantCtx, text: string): Promise<ImportResult> {
  assertPermission(ctx, "products.edit");
  await assertFeature(ctx.storeId, "csvImport", "CSV import");
  if (text.length > 2_000_000) throw new AppError("VALIDATION", "CSV file is too large (max 2 MB)");
  const rows = parseCsv(text.replace(/^﻿/, ""));
  if (rows.length < 2) throw new AppError("VALIDATION", "The CSV file has no product rows");
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const missing = ["handle", "name", "price"].filter((h) => !header.includes(h));
  if (missing.length) throw new AppError("VALIDATION", `Missing required columns: ${missing.join(", ")}`);
  if (rows.length > 2001) throw new AppError("VALIDATION", "Import up to 2,000 rows at a time");
  const col = (r: string[], name: string) => (r[header.indexOf(name)] ?? "").trim().replace(/^'(?=[=+\-@])/, "");

  const groups = new Map<string, { rowNo: number; cells: string[] }[]>();
  rows.slice(1).forEach((r, i) => {
    const handle = slugify(col(r, "handle") || col(r, "name"));
    if (!handle) return;
    groups.set(handle, [...(groups.get(handle) ?? []), { rowNo: i + 2, cells: r }]);
  });

  const cats = await Category.find({ storeId: ctx.storeOid }).select("name").lean();
  const catByName = new Map(cats.map((c) => [c.name.toLowerCase(), String(c._id)]));
  const result: ImportResult = { created: 0, updated: 0, errors: [] };

  for (const [handle, group] of groups) {
    const first = group[0].cells;
    try {
      const optionNames = [1, 2, 3].map((n) => col(first, `option${n}_name`)).filter(Boolean);
      const options = optionNames.map((name, idx) => ({ name, values: [...new Set(group.map((g) => col(g.cells, `option${idx + 1}_value`)).filter(Boolean))] }));
      const existing = await Product.findOne({ storeId: ctx.storeOid, slug: handle }).lean();
      const existingVariants = existing ? await ProductVariant.find({ storeId: ctx.storeOid, productId: existing._id }).lean() : [];
      const variants = group.map((g) => ({
        optionValues: optionNames.map((_, idx) => col(g.cells, `option${idx + 1}_value`)),
        sku: col(g.cells, "sku"),
        barcode: "",
        price: parseMajor(col(g.cells, "price") || "0"),
        mrp: col(g.cells, "mrp") ? parseMajor(col(g.cells, "mrp")) : 0,
        costPrice: col(g.cells, "cost") ? parseMajor(col(g.cells, "cost")) : 0,
        weightGrams: 0,
        initialStock: Math.max(0, parseInt(col(g.cells, "stock") || "0", 10) || 0),
        lowStockThreshold: 5,
        image: null,
        active: true,
      }));
      const imageUrl = col(first, "image_url");
      const status = col(first, "status").toUpperCase();
      await saveProduct(ctx, existing ? String(existing._id) : null, {
        name: col(first, "name") || existing?.name,
        slug: handle,
        description: existing?.description ?? textToHtml(col(first, "description")),
        shortDescription: col(first, "description").slice(0, 300),
        categoryId: catByName.get(col(first, "category").toLowerCase()) ?? (existing?.categoryId ? String(existing.categoryId) : null),
        collectionIds: (existing?.collectionIds ?? []).map(String),
        vendor: col(first, "vendor"),
        tags: col(first, "tags").split("|").map((t) => t.trim()).filter(Boolean),
        status: ["DRAFT", "ACTIVE", "ARCHIVED"].includes(status) ? status : existing?.status ?? "DRAFT",
        images: existing?.images?.length ? existing.images.map((i: { url: string; assetId?: unknown; alt?: string | null }) => ({ url: i.url, assetId: i.assetId ? String(i.assetId) : null, alt: i.alt ?? "" })) : imageUrl && isAllowedImageUrl(imageUrl) ? [{ url: imageUrl, assetId: null, alt: "" }] : [],
        options,
        attributes: existing?.attributes ?? [],
        taxRateBp: existing?.taxRateBp ?? 0,
        variants: variants.map((v) => ({ ...v, initialStock: existingVariants.some((ev) => ev.optionValues.join("|").toLowerCase() === v.optionValues.join("|").toLowerCase()) ? 0 : v.initialStock })),
      });
      if (existing) result.updated++;
      else result.created++;
    } catch (err) {
      result.errors.push({ row: group[0].rowNo, message: `${handle}: ${toErrorPayload(err).message}` });
      if (toErrorPayload(err).code === "LIMIT_EXCEEDED") break;
    }
  }
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "import.products", metadata: { created: result.created, updated: result.updated, errors: result.errors.length } });
  return result;
}

export type { Types };
