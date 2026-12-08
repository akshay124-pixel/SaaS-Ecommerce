import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listCatalog } from "@/server/services/storefront.service";
import { CatalogView, parseListing, type SearchParams } from "@/components/storefront/catalog";
import { requireOpenSite, headerState, canonical } from "../../_lib";

type P = { params: Promise<{ site: string; slug: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { site, slug } = await params;
  const { store, base } = await requireOpenSite(site);
  const r = await listCatalog(store.id, { category: slug, page: 1 });
  if (!r?.category) return {};
  return { title: r.category.name, description: r.category.description || undefined, alternates: { canonical: canonical(store, base, `/categories/${slug}`) } };
}

export default async function CategoryPage({ params, searchParams }: P) {
  const { site, slug } = await params;
  const sp = await searchParams;
  const { store, ctx } = await requireOpenSite(site);
  const query = { ...parseListing(sp), category: slug };
  const [result, { wished }] = await Promise.all([listCatalog(store.id, query), headerState(store.id)]);
  if (!result?.category) notFound();
  const children = result.category.children.length ? (
    <ul className="mb-8 flex flex-wrap gap-2">
      {result.category.children.map((c) => (
        <li key={c.id}>
          <Link href={`${ctx.base}/categories/${c.slug}`} className="inline-block rounded-full border border-sf-border px-4 py-1.5 text-[0.9em] hover:bg-sf-surface">
            {c.name}
          </Link>
        </li>
      ))}
    </ul>
  ) : null;
  return <CatalogView ctx={ctx} path={`/categories/${slug}`} title={result.category.name} description={result.category.description} result={result} query={query} sp={sp} wished={wished} extraTop={children} />;
}
