import type { Metadata } from "next";
import { getSettings } from "@/server/services/settings.service";
import { SeoSettings, SocialSettings } from "@/components/merchant/settings-forms";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "SEO & social" };

export default async function SeoPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "store.settings", "/settings/seo");
  const s = await getSettings(ctx);
  return (
    <>
      <SeoSettings storeId={storeId} initial={{ title: s.seo?.title ?? "", description: s.seo?.description ?? "" }} />
      <SocialSettings storeId={storeId} initial={{ instagram: s.social?.instagram ?? "", facebook: s.social?.facebook ?? "", youtube: s.social?.youtube ?? "", x: s.social?.x ?? "" }} />
    </>
  );
}
