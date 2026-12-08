import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listCatalog } from "@/server/services/storefront.service";
import { CatalogView, parseListing, type SearchParams } from "@/components/storefront/catalog";
import { requireOpenSite, headerState, canonical } from "../../_lib";

type P = { params: Promise<{ site: string; slug: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { site, slug } = await params;
  const { store, base } = await requireOpenSite(site);
  const r = await listCatalog(store.id, { collection: slug, page: 1 });
  if (!r?.collection) return {};
  return { title: r.collection.seo?.title || r.collection.name, description: r.collection.seo?.description || r.collection.description || undefined, alternates: { canonical: canonical(store, base, `/collections/${slug}`) } };
}

export default async function CollectionPage({ params, searchParams }: P) {
  const { site, slug } = await params;
  const sp = await searchParams;
  const { store, ctx } = await requireOpenSite(site);
  const query = { ...parseListing(sp), collection: slug };
  const [result, { wished }] = await Promise.all([listCatalog(store.id, query), headerState(store.id)]);
  if (!result?.collection) notFound();
  return <CatalogView ctx={ctx} path={`/collections/${slug}`} title={result.collection.name} description={result.collection.description} result={result} query={query} sp={sp} wished={wished} />;
}
