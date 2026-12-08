import type { Metadata } from "next";
import { getDraft, themeAvailability } from "@/server/services/site.service";
import { PageHeader } from "@/components/ui/misc";
import { ThemeGallery } from "@/components/merchant/themes";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "Themes" };

export default async function ThemesPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "store.view", "/themes");
  const [themes, draft] = await Promise.all([themeAvailability(storeId), getDraft(ctx)]);
  return (
    <>
      <PageHeader title="Themes" description="A theme sets your store's layout, typography and style. Switching keeps your products, pages, menus and brand colours; a checkpoint is saved first so you can undo." />
      <ThemeGallery storeId={storeId} themes={themes.filter((t) => t.enabled || t.id === draft.themeId)} current={draft.themeId} canEdit={ctx.permissions.has("builder.edit")} />
    </>
  );
}
