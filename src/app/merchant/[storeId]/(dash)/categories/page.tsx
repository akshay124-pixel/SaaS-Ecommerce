import type { Metadata } from "next";
import { listCategories } from "@/server/services/catalog.service";
import { PageHeader } from "@/components/ui/misc";
import { CategoryManager } from "@/components/merchant/catalog-manager";
import { pageCtx } from "../../../_lib";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "products.view", "/categories");
  const cats = await listCategories(ctx);
  return (
    <>
      <PageHeader title="Categories" description="Organise products into categories and subcategories. Customers browse and filter by them." />
      <CategoryManager
        storeId={storeId}
        canEdit={ctx.permissions.has("products.edit")}
        rows={cats.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          parentId: c.parentId ? String(c.parentId) : null,
          description: c.description ?? "",
          image: c.image?.url ? { url: c.image.url, assetId: c.image.assetId ? String(c.image.assetId) : null, alt: c.image.alt ?? "" } : null,
          sortOrder: c.sortOrder ?? 0,
          active: c.active !== false,
          seo: { title: c.seo?.title ?? "", description: c.seo?.description ?? "" },
          productCount: c.productCount,
        }))}
      />
    </>
  );
}
