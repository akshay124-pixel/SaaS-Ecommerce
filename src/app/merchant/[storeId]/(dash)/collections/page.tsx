import type { Metadata } from "next";
import { listCategories, listCollections } from "@/server/services/catalog.service";
import { PageHeader } from "@/components/ui/misc";
import { CollectionManager } from "@/components/merchant/catalog-manager";
import { pageCtx } from "../../../_lib";

export const metadata: Metadata = { title: "Collections" };

export default async function CollectionsPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "products.view", "/collections");
  const [cols, cats] = await Promise.all([listCollections(ctx), listCategories(ctx)]);
  return (
    <>
      <PageHeader title="Collections" description="Curated groups of products for campaigns, menus and homepage sections." />
      <CollectionManager
        storeId={storeId}
        canEdit={ctx.permissions.has("products.edit")}
        categories={cats.map((c) => ({ id: c.id, name: c.name }))}
        rows={cols.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description ?? "",
          image: c.image?.url ? { url: c.image.url, assetId: c.image.assetId ? String(c.image.assetId) : null, alt: c.image.alt ?? "" } : null,
          type: c.type as "MANUAL" | "AUTOMATED",
          rules: (c.rules ?? []).map((r: { field: string; value: string }) => ({ field: r.field as "tag", value: r.value })),
          featured: !!c.featured,
          active: c.active !== false,
          sortOrder: c.sortOrder ?? 0,
          seo: { title: c.seo?.title ?? "", description: c.seo?.description ?? "" },
          productCount: c.productCount,
        }))}
      />
    </>
  );
}
