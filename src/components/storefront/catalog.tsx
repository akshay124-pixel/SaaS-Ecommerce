import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/ui/cn";
import { parseMajor, toMajorString } from "@/lib/money";
import type { Facet, ListingQuery, ProductCard } from "@/server/services/storefront.service";
import { ProductGrid } from "./product-card";
import { AutoSubmitSelect } from "./client-catalog";
import type { SfCtx } from "./context";

export type SearchParams = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const many = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
const money = (v: string | undefined) => {
  if (!v) return undefined;
  try {
    return parseMajor(v);
  } catch {
    return undefined;
  }
};

/** Parses listing filters from the URL. Option filters use `o.<OptionName>=value`. */
export function parseListing(sp: SearchParams): ListingQuery {
  const options: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(sp)) if (k.startsWith("o.") && k.length < 44) options[k.slice(2)] = many(v).slice(0, 20).map((x) => x.slice(0, 40));
  return {
    q: one(sp.q)?.slice(0, 100),
    sort: one(sp.sort),
    page: Math.max(1, Number(one(sp.page)) || 1),
    min: money(one(sp.min)),
    max: money(one(sp.max)),
    inStock: one(sp.stock) === "1",
    options,
  };
}

const SORTS = [
  ["featured", "Featured"],
  ["newest", "Newest"],
  ["best", "Best selling"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["rating", "Top rated"],
] as const;

export function CatalogView({ ctx, path, title, description, result, query, sp, wished, extraTop }: { ctx: SfCtx; path: string; title: string; description?: string; result: { products: ProductCard[]; total: number; page: number; pages: number; facets: Facet[]; priceRange: { min: number; max: number } | null }; query: ListingQuery; sp: SearchParams; wished: string[]; extraTop?: React.ReactNode }) {
  const hrefFor = (page: number) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) for (const x of many(v)) if (k !== "page") u.append(k, x);
    if (page > 1) u.set("page", String(page));
    const s = u.toString();
    return `${ctx.base}${path}${s ? `?${s}` : ""}`;
  };
  const activeFilters = Object.values(query.options ?? {}).flat().length + (query.min ? 1 : 0) + (query.max ? 1 : 0) + (query.inStock ? 1 : 0);
  const filters = (
    <form action={`${ctx.base}${path}`} method="get" className="space-y-6 text-[0.92em]">
      {query.q ? <input type="hidden" name="q" value={query.q} /> : null}
      {query.sort ? <input type="hidden" name="sort" value={query.sort} /> : null}
      <fieldset>
        <legend className="mb-2 font-semibold">Availability</legend>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="stock" value="1" defaultChecked={query.inStock} className="size-4 accent-[var(--sf-primary)]" /> In stock only
        </label>
      </fieldset>
      {result.priceRange ? (
        <fieldset>
          <legend className="mb-2 font-semibold">Price (₹)</legend>
          <div className="flex items-center gap-2">
            <input name="min" inputMode="decimal" placeholder={toMajorString(result.priceRange.min).replace(/\.00$/, "")} defaultValue={query.min ? toMajorString(query.min) : ""} className="sf-input !h-9" aria-label="Minimum price" />
            <span aria-hidden>–</span>
            <input name="max" inputMode="decimal" placeholder={toMajorString(result.priceRange.max).replace(/\.00$/, "")} defaultValue={query.max ? toMajorString(query.max) : ""} className="sf-input !h-9" aria-label="Maximum price" />
          </div>
        </fieldset>
      ) : null}
      {result.facets.map((f) => (
        <fieldset key={f.name}>
          <legend className="mb-2 font-semibold">{f.name}</legend>
          <div className="flex flex-wrap gap-2">
            {f.values.map((v) => (
              <label key={v.value} className="cursor-pointer">
                <input type="checkbox" name={`o.${f.name}`} value={v.value} defaultChecked={query.options?.[f.name]?.includes(v.value)} className="peer sr-only" />
                <span className="inline-block rounded-full border border-sf-border px-3 py-1 peer-checked:border-sf-primary peer-checked:bg-sf-primary peer-checked:text-sf-on-primary peer-focus-visible:outline-2 peer-focus-visible:outline-sf-primary">
                  {v.value} <span className="opacity-60">({v.count})</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="flex gap-2">
        <button type="submit" className="sf-btn sf-btn-primary !min-h-10 flex-1" data-style={ctx.theme.buttons.style}>
          Apply filters
        </button>
        {activeFilters ? (
          <Link href={`${ctx.base}${path}${query.q ? `?q=${encodeURIComponent(query.q)}` : ""}`} className="sf-btn sf-btn-secondary !min-h-10">
            Clear
          </Link>
        ) : null}
      </div>
    </form>
  );
  return (
    <div className="sf-container py-8 @3xl:py-12">
      <nav aria-label="Breadcrumb" className="mb-4 text-[0.85em] opacity-65">
        <Link href={ctx.base || "/"} className="hover:underline">
          Home
        </Link>{" "}
        / <span aria-current="page">{title}</span>
      </nav>
      <header className="mb-6 flex flex-col gap-2">
        <h1 className="sf-heading text-[2em] @3xl:text-[2.6em]">{title}</h1>
        {description ? <p className="max-w-2xl whitespace-pre-line opacity-75">{description}</p> : null}
      </header>
      {extraTop}
      <div className="grid gap-8 @4xl:grid-cols-[240px_1fr]">
        <aside className="hidden @4xl:block" aria-label="Filters">
          {filters}
        </aside>
        <div>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-sf-border pb-4">
            <p className="text-[0.9em] opacity-70" aria-live="polite">
              {result.total} {result.total === 1 ? "product" : "products"}
            </p>
            <div className="flex items-center gap-2">
              <details className="relative @4xl:hidden">
                <summary className="sf-btn sf-btn-secondary !min-h-9 cursor-pointer list-none">
                  <SlidersHorizontal className="size-4" aria-hidden /> Filters{activeFilters ? ` (${activeFilters})` : ""}
                </summary>
                <div className="absolute right-0 z-20 mt-2 w-[min(88vw,320px)] rounded-[var(--sf-radius)] border border-sf-border bg-sf-bg p-4 shadow-xl">{filters}</div>
              </details>
              <AutoSubmitSelect name="sort" label="Sort by" value={query.sort ?? "featured"} options={SORTS.map(([v, l]) => ({ value: v, label: l }))} />
            </div>
          </div>
          {result.products.length ? (
            <ProductGrid products={result.products} ctx={ctx} wished={wished} className="@4xl:!grid-cols-3 @6xl:!grid-cols-4" />
          ) : (
            <div className="py-20 text-center">
              <p className="sf-heading text-[1.4em]">No products found</p>
              <p className="mt-2 opacity-70">{activeFilters || query.q ? "Try removing filters or searching for something else." : "Products will appear here soon."}</p>
            </div>
          )}
          {result.pages > 1 ? (
            <nav aria-label="Pagination" className="mt-12 flex items-center justify-center gap-2">
              {Array.from({ length: result.pages }, (_, i) => i + 1)
                .filter((p) => p === 1 || p === result.pages || Math.abs(p - result.page) <= 2)
                .map((p, i, arr) => (
                  <span key={p} className="flex items-center gap-2">
                    {i > 0 && p - arr[i - 1] > 1 ? <span aria-hidden>…</span> : null}
                    <Link href={hrefFor(p)} aria-current={p === result.page ? "page" : undefined} className={cn("grid size-10 place-items-center rounded-full border border-sf-border text-[0.9em]", p === result.page && "border-sf-primary bg-sf-primary text-sf-on-primary")}>
                      {p}
                    </Link>
                  </span>
                ))}
            </nav>
          ) : null}
        </div>
      </div>
    </div>
  );
}
