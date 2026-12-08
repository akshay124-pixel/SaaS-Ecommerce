import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppError } from "@/lib/errors";
import { getProductForEdit } from "@/server/services/product.service";
import { ProductEditor } from "@/components/merchant/product-editor";
import { pageCtx } from "../../../../_lib";
import { pickerData } from "../_data";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: { params: Promise<{ storeId: string; productId: string }> }) {
  const { storeId, productId } = await params;
  const ctx = await pageCtx(storeId, "products.edit", `/products/${productId}`);
  const data = await getProductForEdit(ctx, productId).catch((e) => {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  });
  const { product: p, variants } = data;
  const { categories, collections } = await pickerData(ctx);
  return (
    <ProductEditor
      key={String(p.updatedAt ?? "")}
      storeId={storeId}
      categories={categories}
      collections={collections}
      canEditStock={ctx.permissions.has("inventory.edit")}
      initial={{
        id: String(p._id),
        name: p.name,
        slug: p.slug,
        description: p.description ?? "",
        shortDescription: p.shortDescription ?? "",
        categoryId: p.categoryId ? String(p.categoryId) : null,
        collectionIds: (p.collectionIds ?? []).map(String),
        vendor: p.vendor ?? "",
        tags: p.tags ?? [],
        status: p.status as "DRAFT" | "ACTIVE" | "ARCHIVED",
        images: (p.images ?? []).map((i: { url: string; assetId?: unknown; alt?: string | null }) => ({ url: i.url, assetId: i.assetId ? String(i.assetId) : null, alt: i.alt ?? "" })),
        options: (p.options ?? []).map((o: { name?: string | null; values: string[] }) => ({ name: o.name ?? "", values: [...o.values] })),
        attributes: (p.attributes ?? []).map((a: { name?: string | null; value?: string | null }) => ({ name: a.name ?? "", value: a.value ?? "" })),
        taxRateBp: p.taxRateBp ?? 0,
        weightGrams: p.weightGrams ?? 0,
        seo: { title: p.seo?.title ?? "", description: p.seo?.description ?? "" },
        variants: variants.map((v) => ({ optionValues: [...v.optionValues], price: v.price, mrp: v.mrp ?? 0, costPrice: v.costPrice ?? 0, sku: v.sku ?? "", onHand: v.onHand, reserved: v.reserved, lowStockThreshold: v.lowStockThreshold ?? 5, weightGrams: v.weightGrams ?? 0, image: v.image ?? null, active: v.active })),
      }}
    />
  );
}
