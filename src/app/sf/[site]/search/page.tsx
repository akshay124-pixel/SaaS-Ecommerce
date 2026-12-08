import type { Metadata } from "next";
import { listCatalog } from "@/server/services/storefront.service";
import { CatalogView, parseListing, type SearchParams } from "@/components/storefront/catalog";
import { requireOpenSite, headerState } from "../_lib";

type P = { params: Promise<{ site: string }>; searchParams: Promise<SearchParams> };

export const metadata: Metadata = { title: "Search", robots: { index: false, follow: true } };

export default async function SearchPage({ params, searchParams }: P) {
  const { site } = await params;
  const sp = await searchParams;
  const { store, ctx } = await requireOpenSite(site);
  const query = parseListing(sp);
  const [result, { wished }] = await Promise.all([listCatalog(store.id, query), headerState(store.id)]);
  const searchBox = (
    <form action={`${ctx.base}/search`} method="get" role="search" className="mb-8 flex max-w-xl gap-2">
      <label htmlFor="sf-search-q" className="sr-only">
        Search products
      </label>
      <input id="sf-search-q" name="q" type="search" defaultValue={query.q ?? ""} placeholder="Search products" className="sf-input" autoFocus={!query.q} />
      <button type="submit" className="sf-btn sf-btn-primary" data-style={ctx.theme.buttons.style}>
        Search
      </button>
    </form>
  );
  return <CatalogView ctx={ctx} path="/search" title={query.q ? `Results for “${query.q}”` : "Search"} result={result!} query={query} sp={sp} wished={wished} extraTop={searchBox} />;
}
