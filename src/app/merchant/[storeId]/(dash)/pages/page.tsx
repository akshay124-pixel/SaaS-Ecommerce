import type { Metadata } from "next";
import { getDraft } from "@/server/services/site.service";
import { listCategories, listCollections } from "@/server/services/catalog.service";
import { stripHtml } from "@/lib/security/sanitize";
import type { SitePage } from "@/features/builder/site-schema";
import { PageHeader } from "@/components/ui/misc";
import { PagesManager, MenuEditor, type LinkOption, type NavData } from "@/components/merchant/pages-menus";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "Pages & menus" };

export default async function PagesPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "store.view", "/pages");
  const [draft, cats, cols] = await Promise.all([getDraft(ctx), listCategories(ctx), listCollections(ctx)]);
  const pages = draft.pages as SitePage[];
  const textLen = (p: SitePage) => p.sections.filter((s) => s.type === "rich-text").reduce((n, s) => n + stripHtml(String((s.settings as { html?: string }).html ?? "")).length, 0);
  const options: LinkOption[] = [
    { group: "Store", label: "Home", href: "/" },
    { group: "Store", label: "Shop (all products)", href: "/shop" },
    { group: "Store", label: "Search", href: "/search" },
    { group: "Store", label: "Cart", href: "/cart" },
    { group: "Store", label: "My account", href: "/account" },
    { group: "Store", label: "Track orders", href: "/account/orders" },
    { group: "Store", label: "Wishlist", href: "/wishlist" },
    ...pages.filter((p) => p.type !== "home").map((p) => ({ group: "Pages", label: p.title, href: `/pages/${p.slug}` })),
    ...cols.filter((c) => c.active !== false).map((c) => ({ group: "Collections", label: c.name, href: `/collections/${c.slug}` })),
    ...cats.filter((c) => c.active !== false).map((c) => ({ group: "Categories", label: c.name, href: `/categories/${c.slug}` })),
  ];
  const canEdit = ctx.permissions.has("builder.edit");
  return (
    <div className="space-y-6">
      <PageHeader title="Pages & menus" description="Policy pages start as hidden, empty drafts. Write your own policies (we do not generate legal text) and make them visible before launching." />
      <PagesManager
        storeId={storeId}
        canEdit={canEdit}
        pages={pages.map((p) => ({ id: p.id, title: p.title, slug: p.slug, type: p.type, status: p.status, showInNav: p.showInNav, seo: { title: p.seo?.title ?? "", description: p.seo?.description ?? "" }, sections: p.sections.length, needsContent: p.type === "policy" && (p.status !== "live" || textLen(p) <= 40) }))}
      />
      <MenuEditor storeId={storeId} canEdit={canEdit} options={options} initial={draft.navigation as NavData} />
    </div>
  );
}
