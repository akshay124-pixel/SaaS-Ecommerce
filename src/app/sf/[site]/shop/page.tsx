import type { Metadata } from "next";
import { listCatalog } from "@/server/services/storefront.service";
import { CatalogView, parseListing, type SearchParams } from "@/components/storefront/catalog";
import { requireOpenSite, headerState, canonical } from "../_lib";

type P = { params: Promise<{ site: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { site } = await params;
  const { store, base } = await requireOpenSite(site);
  return { title: "All products", alternates: { canonical: canonical(store, base, "/shop") } };
}

export default async function ShopPage({ params, searchParams }: P) {
  const { site } = await params;
  const sp = await searchParams;
  const { store, ctx } = await requireOpenSite(site);
  const query = parseListing(sp);
  const [result, { wished }] = await Promise.all([listCatalog(store.id, query), headerState(store.id)]);
  return <CatalogView ctx={ctx} path="/shop" title="All products" result={result!} query={query} sp={sp} wished={wished} />;
}
