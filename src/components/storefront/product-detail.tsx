"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Minus, Plus, Star } from "lucide-react";
import { cn } from "@/lib/ui/cn";
import { submitReviewAction } from "@/server/actions/storefront";
import type { VariantDto } from "@/server/services/storefront.service";
import { Price, SfImage } from "./primitives";
import { AddToCartButton, WishlistButton } from "./client";
import type { SfMode } from "./context";

type Img = { url: string; alt: string };

export function useBuyBox({ productId, name, options, variants, images, mode, style, cartHref, wished, lowStock = 5 }: { productId: string; name: string; options: { name: string; values: string[] }[]; variants: VariantDto[]; images: Img[]; mode: SfMode; style: string; cartHref: string; wished: boolean; lowStock?: number }) {
  // Preselect the first available variant so the price shown is always a real, purchasable one.
  const initial = variants.find((v) => v.available > 0) ?? variants[0];
  const [sel, setSel] = useState<string[]>(initial?.optionValues ?? []);
  const [qty, setQty] = useState(1);
  const [active, setActive] = useState(0);
  const variant = useMemo(() => variants.find((v) => v.optionValues.every((x, i) => x === sel[i])) ?? null, [variants, sel]);
  const gallery = useMemo(() => {
    const list = [...images];
    for (const v of variants) if (v.image && !list.some((i) => i.url === v.image)) list.push({ url: v.image, alt: `${name} – ${v.title}` });
    return list;
  }, [images, variants, name]);
  const shown = gallery[active] ?? gallery[0];
  const choose = (values: string[]) => {
    setSel(values);
    const v = variants.find((x) => x.optionValues.every((y, i) => y === values[i]));
    const idx = v?.image ? gallery.findIndex((g) => g.url === v.image) : -1;
    if (idx >= 0) setActive(idx);
  };

  const isAvailable = (optIndex: number, value: string) => variants.some((v) => v.available > 0 && v.optionValues[optIndex] === value && v.optionValues.every((x, i) => i >= optIndex || x === sel[i]));
  const maxQty = Math.min(10, variant?.available ?? 0);

  return {
    gallery: (
      <div className="flex flex-col gap-3 @3xl:sticky @3xl:top-24">
        <SfImage src={shown?.url} alt={shown?.alt ?? name} className="aspect-square rounded-[var(--sf-radius)] @3xl:aspect-[4/5]" sizes="(min-width: 768px) 50vw, 100vw" priority />
        {gallery.length > 1 ? (
          <ul className="flex gap-2 overflow-x-auto sf-scrollbar-none" aria-label="Product images">
            {gallery.map((g, i) => (
              <li key={g.url}>
                <button type="button" onClick={() => setActive(i)} aria-label={`Show image ${i + 1}`} aria-pressed={shown?.url === g.url} className={cn("block size-18 shrink-0 overflow-hidden rounded-[calc(var(--sf-radius)*0.6)] border-2", shown?.url === g.url ? "border-sf-primary" : "border-transparent")}>
                  <SfImage src={g.url} alt="" className="size-full" sizes="72px" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    ),
    box: (
      <div className="flex flex-col gap-5">
        {variant ? <Price price={variant.price} mrp={variant.mrp} size="lg" /> : <p className="opacity-70">Select options to see the price</p>}
        <p className="-mt-3 text-[0.8em] opacity-60">Inclusive of all taxes. Shipping calculated at checkout.</p>
        {options.map((o, oi) => (
          <fieldset key={o.name}>
            <legend className="mb-2 text-[0.9em] font-semibold">
              {o.name}: <span className="font-normal opacity-75">{sel[oi]}</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {o.values.map((v) => {
                const ok = isAvailable(oi, v);
                const on = sel[oi] === v;
                return (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      const next = [...sel];
                      next[oi] = v;
                      // If the combination doesn't exist, jump to the first variant with this value.
                      if (!variants.some((x) => x.optionValues.every((y, i) => y === next[i]))) {
                        const alt = variants.find((x) => x.optionValues[oi] === v && x.available > 0) ?? variants.find((x) => x.optionValues[oi] === v);
                        if (alt) return choose(alt.optionValues);
                      }
                      choose(next);
                    }}
                    className={cn("min-w-12 rounded-[calc(var(--sf-radius)*0.6)] border px-4 py-2 text-[0.9em] transition", on ? "border-sf-primary bg-sf-primary text-sf-on-primary" : "border-sf-border hover:border-sf-text", !ok && !on && "opacity-45 line-through")}
                  >
                    {v}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
        <div aria-live="polite" className="text-[0.9em]">
          {!variant ? <span className="opacity-70">This combination isn&apos;t available.</span> : variant.available <= 0 ? <span className="font-medium text-sf-sale">Out of stock</span> : variant.available <= lowStock ? <span className="font-medium text-sf-sale">Only {variant.available} left</span> : <span className="opacity-70">In stock</span>}
        </div>
        <div className="flex flex-wrap items-stretch gap-3">
          <div className="flex items-center rounded-[var(--sf-radius)] border border-sf-border">
            <button type="button" className="grid size-11 place-items-center disabled:opacity-40" aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => setQty((q) => Math.max(1, q - 1))}>
              <Minus className="size-4" />
            </button>
            <span className="w-8 text-center tabular-nums" aria-live="polite" aria-label={`Quantity ${qty}`}>
              {qty}
            </span>
            <button type="button" className="grid size-11 place-items-center disabled:opacity-40" aria-label="Increase quantity" disabled={qty >= maxQty} onClick={() => setQty((q) => Math.min(maxQty, q + 1))}>
              <Plus className="size-4" />
            </button>
          </div>
          <AddToCartButton variantId={variant?.id ?? null} quantity={Math.min(qty, Math.max(1, maxQty))} disabled={!variant || variant.available <= 0} mode={mode} style={style} className="min-h-12 flex-1" label={variant && variant.available <= 0 ? "Sold out" : "Add to cart"} cartHref={cartHref} />
          <WishlistButton productId={productId} initial={wished} mode={mode} className="size-12 rounded-[var(--sf-radius)] border border-sf-border" />
        </div>
        {variant?.sku ? <p className="text-[0.78em] opacity-50">SKU: {variant.sku}</p> : null}
      </div>
    ),
  };
}

/** Wrapper so the server page can place gallery and buy box in separate grid cells while sharing state. */
export function ProductHero(props: Parameters<typeof useBuyBox>[0] & { header: React.ReactNode; below: React.ReactNode }) {
  const { gallery, box } = useBuyBox(props);
  return (
    <div className="grid gap-8 @3xl:grid-cols-2 @5xl:gap-14">
      <div>{gallery}</div>
      <div className="flex flex-col gap-6">
        {props.header}
        {box}
        {props.below}
      </div>
    </div>
  );
}

export function ReviewForm({ productId, signedIn, loginHref }: { productId: string; signedIn: boolean; loginHref: string }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  if (!signedIn)
    return (
      <p className="text-[0.9em] opacity-75">
        <Link href={loginHref} className="underline">
          Sign in
        </Link>{" "}
        to review a product you&apos;ve received.
      </p>
    );
  if (done) return <p className="text-[0.92em]">Thanks! Your review will appear once the store approves it.</p>;
  if (!open)
    return (
      <button type="button" className="sf-btn sf-btn-secondary" onClick={() => setOpen(true)}>
        Write a review
      </button>
    );
  return (
    <form
      className="flex max-w-xl flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!rating) return toast.error("Choose a star rating");
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await submitReviewAction({ productId, rating, title: String(fd.get("title") ?? ""), body: String(fd.get("body") ?? "") });
          if (res.ok) setDone(true);
          else toast.error(res.error.message);
        });
      }}
    >
      <fieldset>
        <legend className="mb-1 text-[0.9em] font-medium">Your rating</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={`${n} star${n > 1 ? "s" : ""}`} aria-pressed={rating === n} onClick={() => setRating(n)}>
              <Star className={cn("size-6", n <= rating ? "fill-current text-sf-secondary" : "opacity-40")} />
            </button>
          ))}
        </div>
      </fieldset>
      <label className="text-[0.9em]">
        Title
        <input name="title" maxLength={120} className="sf-input mt-1" />
      </label>
      <label className="text-[0.9em]">
        Review
        <textarea name="body" maxLength={3000} rows={4} className="sf-input mt-1 !h-auto py-2" />
      </label>
      <button type="submit" disabled={pending} className="sf-btn sf-btn-primary self-start">
        {pending ? "Submitting…" : "Submit review"}
      </button>
    </form>
  );
}
