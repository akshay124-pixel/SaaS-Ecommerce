import { notFound } from "next/navigation";
import { SectionView } from "@/components/storefront/sections";
import { requireOpenSite, pageSectionData, headerState } from "./_lib";

export default async function StoreHome({ params }: { params: Promise<{ site: string }> }) {
  const { site } = await params;
  const { store, content, ctx, preview } = await requireOpenSite(site);
  const home = content.pages.find((p) => p.type === "home");
  if (!home) notFound();
  const [{ sections, data }, { wished }] = await Promise.all([pageSectionData(store, home, preview), headerState(store.id)]);
  return (
    <>
      {sections.map((s) => (
        <SectionView key={s.id} section={s} ctx={ctx} data={data[s.id]} wished={wished} />
      ))}
    </>
  );
}
