import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getProductDetail } from "@/server/services/storefront.service";
import { toMajorString } from "@/lib/money";
import { ProductHero, ReviewForm } from "@/components/storefront/product-detail";
import { ProductGrid } from "@/components/storefront/product-card";
import { Stars } from "@/components/storefront/primitives";
import { requireOpenSite, headerState, canonical } from "../../_lib";

type P = { params: Promise<{ site: string; slug: string }> };

const load = cache(async (site: string, slug: string) => {
  const s = await requireOpenSite(site);
  const detail = await getProductDetail(s.store.id, slug);
  if (!detail || !detail.variants.length) notFound();
  return { ...s, detail };
});

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { site, slug } = await params;
  const { detail, store, base } = await load(site, slug);
  const p = detail.product;
  const description = p.seo?.description || p.shortDescription || undefined;
  return {
    title: p.seo?.title || p.name,
    description,
    alternates: { canonical: canonical(store, base, `/products/${p.slug}`) },
    openGraph: { title: p.name, description, images: p.images.slice(0, 1).map((i) => ({ url: i.url, alt: i.alt })) },
  };
}

/** JSON-LD must not be able to break out of its script tag. */
const jsonLd = (o: unknown) => JSON.stringify(o).replace(/</g, "\\u003c");

export default async function ProductPage({ params }: P) {
  const { site, slug } = await params;
  const { store, ctx, base, detail } = await load(site, slug);
  const { product: p, variants, category, reviews, related } = detail;
  const { wished, customer } = await headerState(store.id);
  const url = canonical(store, base, `/products/${p.slug}`);
  const structured = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    image: p.images.map((i) => i.url),
    description: p.shortDescription || undefined,
    sku: variants[0]?.sku || undefined,
    brand: p.vendor ? { "@type": "Brand", name: p.vendor } : undefined,
    offers: variants.map((v) => ({ "@type": "Offer", url, priceCurrency: "INR", price: toMajorString(v.price), availability: v.available > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", name: v.title })),
    ...(p.ratingCount > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: p.ratingAvg.toFixed(1), reviewCount: p.ratingCount } } : {}),
  };

  return (
    <div className="sf-container py-8 @3xl:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structured) }} />
      <nav aria-label="Breadcrumb" className="mb-6 text-[0.85em] opacity-65">
        <Link href={ctx.base || "/"} className="hover:underline">
          Home
        </Link>
        {category ? (
          <>
            {" / "}
            <Link href={`${ctx.base}/categories/${category.slug}`} className="hover:underline">
              {category.name}
            </Link>
          </>
        ) : null}
        {" / "}
        <span aria-current="page">{p.name}</span>
      </nav>
      <ProductHero
        productId={p.id}
        name={p.name}
        options={p.options}
        variants={variants}
        images={p.images}
        mode="live"
        style={ctx.theme.buttons.style}
        cartHref={`${ctx.base}/cart`}
        wished={wished.includes(p.id)}
        header={
          <div className="flex flex-col gap-2">
            {p.vendor ? <p className="text-[0.8em] font-semibold tracking-[0.12em] uppercase opacity-60">{p.vendor}</p> : null}
            <h1 className="sf-heading text-[1.9em] @3xl:text-[2.3em]">{p.name}</h1>
            {store.reviewsEnabled && p.ratingCount > 0 ? (
              <a href="#reviews" className="w-fit">
                <Stars value={p.ratingAvg} count={p.ratingCount} className="text-sf-secondary" />
              </a>
            ) : null}
            {p.shortDescription ? <p className="opacity-80">{p.shortDescription}</p> : null}
          </div>
        }
        below={
          <div className="divide-y divide-sf-border border-y border-sf-border">
            {p.description ? (
              <details open className="group py-1">
                <summary className="cursor-pointer list-none py-3 font-medium [&::-webkit-details-marker]:hidden">Description</summary>
                {/* Product descriptions are sanitised on write. */}
                <div className="prose-content pb-4 text-[0.95em] opacity-85" dangerouslySetInnerHTML={{ __html: p.description }} />
              </details>
            ) : null}
            {p.attributes.length ? (
              <details className="py-1">
                <summary className="cursor-pointer list-none py-3 font-medium [&::-webkit-details-marker]:hidden">Details</summary>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 pb-4 text-[0.92em]">
                  {p.attributes.map((a) => (
                    <div key={a.name} className="contents">
                      <dt className="opacity-60">{a.name}</dt>
                      <dd>{a.value}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ) : null}
            {ctx.policies.length ? (
              <details className="py-1">
                <summary className="cursor-pointer list-none py-3 font-medium [&::-webkit-details-marker]:hidden">Shipping & returns</summary>
                <ul className="space-y-1 pb-4 text-[0.92em]">
                  {ctx.policies.map((x) => (
                    <li key={x.slug}>
                      <Link className="underline" href={`${ctx.base}/pages/${x.slug}`}>
                        {x.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
        }
      />

      {store.reviewsEnabled ? (
        <section id="reviews" aria-labelledby="reviews-h" className="mt-16 border-t border-sf-border pt-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="reviews-h" className="sf-heading text-[1.6em]">
                Customer reviews
              </h2>
              {p.ratingCount > 0 ? <Stars value={p.ratingAvg} count={p.ratingCount} className="mt-1 text-sf-secondary" /> : <p className="mt-1 opacity-65">No reviews yet.</p>}
            </div>
            <ReviewForm productId={p.id} signedIn={Boolean(customer)} loginHref={`${ctx.base}/account/login?next=${encodeURIComponent(`${ctx.base}/products/${p.slug}#reviews`)}`} />
          </div>
          {reviews.length ? (
            <ul className="grid gap-5 @3xl:grid-cols-2">
              {reviews.map((r) => (
                <li key={r.id} className="rounded-[var(--sf-radius)] border border-sf-border p-5">
                  <Stars value={r.rating} className="text-sf-secondary" />
                  {r.title ? <p className="mt-2 font-semibold">{r.title}</p> : null}
                  {r.body ? <p className="mt-1 text-[0.95em] whitespace-pre-line opacity-85">{r.body}</p> : null}
                  <p className="mt-3 text-[0.8em] opacity-60">
                    {r.author} · Verified buyer · {new Date(r.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {related.length ? (
        <section aria-labelledby="related-h" className="mt-16 border-t border-sf-border pt-10">
          <h2 id="related-h" className="sf-heading mb-6 text-[1.6em]">
            You may also like
          </h2>
          <ProductGrid products={related.slice(0, 4)} ctx={ctx} wished={wished} columns={4} />
        </section>
      ) : null}
    </div>
  );
}
