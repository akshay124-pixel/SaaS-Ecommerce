import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/ui/cn";
import { discountPercent } from "@/lib/money";
import type { ProductCard as Card } from "@/server/services/storefront.service";
import { Price, Stars } from "./primitives";
import { AddToCartButton, WishlistButton } from "./client";
import { RATIO_CLASS } from "./theme";
import type { SfCtx } from "./context";

/** Product card; its layout comes from theme settings (standard / minimal / overlay / compact). */
export function ProductCard({ product: p, ctx, wished = false, priority = false }: { product: Card; ctx: SfCtx; wished?: boolean; priority?: boolean }) {
  const c = ctx.theme.productCard;
  const href = `${ctx.base}/products/${p.slug}`;
  const off = p.mrp ? discountPercent(p.mrp, p.price) : 0;
  const overlay = c.layout === "overlay";
  return (
    <article className={cn("group relative flex flex-col", c.layout === "compact" && "rounded-[var(--sf-radius)] bg-sf-surface p-2 shadow-[0_1px_2px_rgb(0_0_0/0.05)]")}>
      <Link href={href} className="block focus-visible:outline-offset-4" aria-label={p.name}>
        <div className={cn("relative overflow-hidden rounded-[var(--sf-radius)] bg-[color-mix(in_oklab,var(--sf-text)_6%,var(--sf-surface))]", RATIO_CLASS[c.imageRatio])}>
          {p.image ? (
            <>
              <Image src={p.image} alt={p.imageAlt} fill priority={priority} sizes="(min-width: 1024px) 25vw, 50vw" className={cn("object-cover transition duration-700", c.hoverSecondImage && p.image2 ? "group-hover:opacity-0" : "group-hover:scale-[1.03]")} />
              {c.hoverSecondImage && p.image2 ? <Image src={p.image2} alt="" fill sizes="(min-width: 1024px) 25vw, 50vw" className="object-cover opacity-0 transition duration-700 group-hover:opacity-100" /> : null}
            </>
          ) : null}
          <div className="absolute top-2 left-2 flex flex-col gap-1.5">
            {!p.available ? <span className="rounded-full bg-sf-text px-2.5 py-1 text-[0.7em] font-semibold text-sf-bg">Sold out</span> : null}
            {p.available && off > 0 && c.showDiscountBadge ? <span className="rounded-full bg-sf-sale px-2.5 py-1 text-[0.7em] font-semibold text-white">-{off}%</span> : null}
          </div>
          {overlay ? (
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 pt-12 text-white">
              <h3 className="sf-heading text-[1.05em]">{p.name}</h3>
              <Price price={p.price} priceMax={p.priceMax} mrp={p.mrp} size="sm" className="mt-1 [&_.text-sf-sale]:text-white" />
            </div>
          ) : null}
        </div>
      </Link>
      <div className="absolute top-2 right-2 opacity-100 transition @3xl:opacity-0 @3xl:group-focus-within:opacity-100 @3xl:group-hover:opacity-100">
        <WishlistButton productId={p.id} initial={wished} mode={ctx.mode} />
      </div>
      {!overlay ? (
        <div className={cn("flex flex-1 flex-col pt-3", c.layout === "minimal" && "items-center text-center", c.layout === "compact" && "px-1 pt-2")}>
          {c.showVendor && p.vendor ? <p className="mb-0.5 text-[0.72em] tracking-wider uppercase opacity-55">{p.vendor}</p> : null}
          <h3 className={cn("leading-snug", c.layout === "minimal" ? "sf-heading text-[1.05em]" : "text-[0.95em] font-medium", c.layout === "compact" && "line-clamp-2 text-[0.88em]")}>
            <Link href={href} className="sf-link-underline">
              {p.name}
            </Link>
          </h3>
          {c.showRating && p.ratingCount > 0 ? <Stars value={p.ratingAvg} count={p.ratingCount} className="mt-1 text-[0.85em] text-sf-secondary" /> : null}
          <Price price={p.price} priceMax={p.priceMax} mrp={p.mrp} size="sm" className={cn("mt-1.5", c.layout === "minimal" && "justify-center")} />
          {c.layout === "compact" && ctx.store.open ? (
            p.singleVariantId && p.available ? (
              <AddToCartButton variantId={p.singleVariantId} mode={ctx.mode} style={ctx.theme.buttons.style} className="mt-auto !min-h-9 w-full !px-3 !text-[0.82em]" label="Add" cartHref={`${ctx.base}/cart`} />
            ) : (
              <Link href={href} className="sf-btn sf-btn-secondary mt-auto !min-h-9 w-full !px-3 !text-[0.82em]">
                {p.available ? "Choose options" : "View"}
              </Link>
            )
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function ProductGrid({ products, ctx, columns, wished = [], className }: { products: Card[]; ctx: SfCtx; columns?: number; wished?: string[]; className?: string }) {
  const desktop = columns ?? ctx.theme.grid.columnsDesktop;
  const mobile = ctx.theme.grid.columnsMobile;
  const gap = ctx.theme.grid.density === "compact" ? "gap-x-3 gap-y-6 @3xl:gap-x-4" : "gap-x-4 gap-y-10 @3xl:gap-x-6";
  const colClass = { 2: "@4xl:grid-cols-2", 3: "@4xl:grid-cols-3", 4: "@4xl:grid-cols-4", 5: "@4xl:grid-cols-4 @6xl:grid-cols-5" }[Math.min(5, Math.max(2, desktop)) as 2 | 3 | 4 | 5];
  return (
    <div className={cn("grid", mobile === 1 ? "grid-cols-1" : "grid-cols-2", "@3xl:grid-cols-3", colClass, gap, className)}>
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} ctx={ctx} wished={wished.includes(p.id)} priority={i < 4} />
      ))}
    </div>
  );
}
