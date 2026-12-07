import "server-only";
import { Store, StoreSettings, Product, SiteDraft, Category } from "@/models";
import { stripHtml } from "@/lib/security/sanitize";
import { assertPermission, type MerchantCtx } from "@/server/context";
import type { SitePage } from "@/features/builder/site-schema";

export type ChecklistItem = { id: string; label: string; done: boolean; required: boolean; href: string; hint: string };

/** Actionable launch checklist computed from real store data. */
export async function launchChecklist(ctx: MerchantCtx): Promise<{ items: ChecklistItem[]; readyToPublish: boolean; completed: number }> {
  assertPermission(ctx, "store.view");
  const [store, settings, activeProducts, draft, cats] = await Promise.all([
    Store.findById(ctx.storeOid).lean(),
    StoreSettings.findOne({ storeId: ctx.storeOid }).lean(),
    Product.countDocuments({ storeId: ctx.storeOid, status: "ACTIVE", totalAvailable: { $gt: 0 } }),
    SiteDraft.findOne({ storeId: ctx.storeOid }).lean(),
    Category.countDocuments({ storeId: ctx.storeOid }),
  ]);
  const pages = (draft?.pages ?? []) as SitePage[];
  const policyLive = (slug: string) => {
    const p = pages.find((x) => x.slug === slug);
    if (!p || p.status !== "live") return false;
    return p.sections.some((s) => s.type === "rich-text" && stripHtml(String((s.settings as { html?: string }).html ?? "")).length > 40);
  };
  const steps = new Set(store?.onboarding?.completedSteps ?? []);
  const items: ChecklistItem[] = [
    { id: "logo", label: "Upload your logo", done: Boolean(store?.logo?.url), required: false, href: "settings/branding", hint: "A logo makes your store recognisable" },
    { id: "theme", label: "Choose a theme", done: steps.has("theme"), required: false, href: "themes", hint: "Pick the look that suits your brand" },
    { id: "category", label: "Create a category", done: cats > 0, required: false, href: "categories", hint: "Organise products for easier browsing" },
    { id: "product", label: "Add a product with stock", done: activeProducts > 0, required: true, href: "products/new", hint: "Customers need something to buy" },
    { id: "address", label: "Add your business address", done: Boolean(settings?.business?.address?.line1), required: true, href: "settings", hint: "Shown on invoices and used for returns" },
    { id: "shipping", label: "Review shipping & COD", done: steps.has("commerce"), required: false, href: "settings/shipping", hint: "Set delivery charges and COD limits" },
    { id: "shipping-policy", label: "Write your shipping policy", done: policyLive("shipping-policy"), required: true, href: "pages", hint: "Required so customers know delivery terms" },
    { id: "return-policy", label: "Write your return & refund policy", done: policyLive("return-policy"), required: true, href: "pages", hint: "Required for customer trust" },
    { id: "privacy-policy", label: "Write your privacy policy", done: policyLive("privacy-policy"), required: true, href: "pages", hint: "Explain how you use customer data" },
    { id: "terms", label: "Write your terms & conditions", done: policyLive("terms"), required: false, href: "pages", hint: "Recommended" },
    { id: "homepage", label: "Customise your homepage", done: (draft?.revision ?? 1) > 3, required: false, href: "builder", hint: "Add your images and messaging" },
  ];
  const readyToPublish = items.filter((i) => i.required).every((i) => i.done);
  return { items, readyToPublish, completed: items.filter((i) => i.done).length };
}
