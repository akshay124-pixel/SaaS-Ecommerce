import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SectionView } from "@/components/storefront/sections";
import { requireOpenSite, pageSectionData, headerState, canonical } from "../../_lib";

type P = { params: Promise<{ site: string; slug: string }> };

async function load(site: string, slug: string) {
  const s = await requireOpenSite(site);
  const page = s.content.pages.find((p) => p.slug === slug && p.type !== "home" && p.status === "live");
  if (!page) notFound();
  return { ...s, page };
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { site, slug } = await params;
  const { page, store, base } = await load(site, slug);
  return { title: page.seo.title || page.title, description: page.seo.description || undefined, alternates: { canonical: canonical(store, base, `/pages/${slug}`) } };
}

export default async function StorePage({ params }: P) {
  const { site, slug } = await params;
  const { store, page, ctx, preview } = await load(site, slug);
  const [{ sections, data }, { wished }] = await Promise.all([pageSectionData(store, page, preview), headerState(store.id)]);
  return (
    <>
      {sections.map((s) => (
        <SectionView key={s.id} section={s} ctx={ctx} data={data[s.id]} wished={wished} />
      ))}
    </>
  );
}
