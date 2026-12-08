import type { Metadata } from "next";
import { Types } from "mongoose";
import { getDraft } from "@/server/services/site.service";
import { getStore } from "@/server/services/store.service";
import { launchChecklist } from "@/server/services/readiness.service";
import { listCategories, listCollections } from "@/server/services/catalog.service";
import { Product } from "@/models/commerce";
import { getTheme } from "@/features/themes/registry";
import { addableSections } from "@/features/builder/sections";
import type { SiteContent } from "@/features/builder/site-schema";
import { Builder } from "@/components/merchant/builder/builder";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "Website builder" };

export default async function BuilderPage({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<{ page?: string }> }) {
  const [{ storeId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx(storeId, "builder.edit", "/builder");
  const [draft, store, checklist, cats, cols] = await Promise.all([getDraft(ctx), getStore(ctx), launchChecklist(ctx), listCategories(ctx), listCollections(ctx)]);
  const theme = getTheme(draft.themeId);
  const content: SiteContent = { themeId: draft.themeId, themeSettings: draft.themeSettings, globals: draft.globals, navigation: draft.navigation, pages: draft.pages };

  // Names for hand-picked products already referenced by sections (scoped to this store).
  const ids = [...new Set(JSON.stringify(draft.pages).match(/"productIds":\[[^\]]*\]/g)?.flatMap((m) => m.match(/[a-f0-9]{24}/g) ?? []) ?? [])];
  const products = ids.length ? await Product.find({ storeId: ctx.storeOid, _id: { $in: ids.map((i) => new Types.ObjectId(i)) } }).select("name").lean() : [];

  return (
    <Builder
      storeId={storeId}
      storeSlug={store.slug}
      storeName={store.name}
      initial={content}
      revision={draft.revision}
      lastPublishedRevision={draft.lastPublishedRevision || null}
      firstPublish={store.status !== "PUBLISHED" && !store.activeVersionId}
      readyToPublish={checklist.readyToPublish}
      setupItems={checklist.items}
      canPublish={ctx.permissions.has("store.publish")}
      themeName={theme.name}
      themeDefaults={theme.defaults}
      initialPageId={draft.pages.some((p) => p.id === sp.page) ? sp.page! : null}
      allowedSectionTypes={addableSections().filter((d) => !d.themes || d.themes.includes(draft.themeId)).map((d) => d.type)}
      picker={{
        categories: cats.map((c) => ({ id: c.id, name: c.name })),
        collections: cols.map((c) => ({ id: c.id, name: c.name })),
        productNames: Object.fromEntries(products.map((p) => [String(p._id), p.name])),
      }}
    />
  );
}
