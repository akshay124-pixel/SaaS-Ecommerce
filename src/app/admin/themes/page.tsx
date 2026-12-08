import { listThemesAdmin } from "@/server/services/platform.service";
import { PageHeader } from "@/components/ui/misc";
import { ThemesAdmin } from "@/components/admin/forms";
import { adminCtx } from "../_lib";

export const metadata = { title: "Themes" };

export default async function AdminThemes() {
  await adminCtx();
  const themes = await listThemesAdmin();
  return (
    <>
      <PageHeader title="Themes" description="Themes are defined in code (src/features/themes). Here you control availability and premium status." />
      <ThemesAdmin themes={themes} />
    </>
  );
}
