import type { Metadata } from "next";
import { ProductEditor } from "@/components/merchant/product-editor";
import { pageCtx } from "../../../../_lib";
import { pickerData } from "../_data";

export const metadata: Metadata = { title: "Add product" };

export default async function NewProductPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "products.edit", "/products/new");
  const { categories, collections } = await pickerData(ctx);
  return (
    <ProductEditor
      storeId={storeId}
      categories={categories}
      collections={collections}
      canEditStock={ctx.permissions.has("inventory.edit")}
      initial={{ id: null, name: "", slug: "", description: "", shortDescription: "", categoryId: null, collectionIds: [], vendor: "", tags: [], status: "DRAFT", images: [], options: [], attributes: [], taxRateBp: 0, weightGrams: 0, seo: { title: "", description: "" }, variants: [] }}
    />
  );
}
