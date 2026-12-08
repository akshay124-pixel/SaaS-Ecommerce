import type { Metadata } from "next";
import { getStore } from "@/server/services/store.service";
import { getDraft } from "@/server/services/site.service";
import { resolveThemeSettings } from "@/features/themes/settings";
import { getTheme } from "@/features/themes/registry";
import { BrandingSettings } from "@/components/merchant/settings-forms";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "Branding" };

const img = (m: { url?: string | null; assetId?: unknown } | null | undefined) => (m?.url ? { url: m.url, assetId: m.assetId ? String(m.assetId) : null, alt: "" } : null);

export default async function BrandingPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "builder.edit", "/settings/branding");
  const [store, draft] = await Promise.all([getStore(ctx), getDraft(ctx)]);
  const t = resolveThemeSettings(getTheme(draft.themeId).defaults, draft.themeSettings);
  return <BrandingSettings storeId={storeId} initial={{ logo: img(store.logo), favicon: img(store.favicon), description: store.description ?? "", primary: t.colors.primary, secondary: t.colors.secondary, headingFont: t.typography.headingFont, bodyFont: t.typography.bodyFont }} />;
}
