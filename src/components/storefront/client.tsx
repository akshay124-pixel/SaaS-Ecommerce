"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { create } from "zustand";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Heart, Loader2, Menu, Search, ShoppingBag, X } from "lucide-react";
import { cn } from "@/lib/ui/cn";
import { formatMoney } from "@/lib/money";
import { addToCartAction, toggleWishlistAction, newsletterAction, contactAction, suggestAction } from "@/server/actions/storefront";
import type { SfMode } from "./context";

/* ───────────── Cart count (header badge) ───────────── */

export const useCartCount = create<{ count: number | null; set: (n: number) => void }>((set) => ({ count: null, set: (count) => set({ count }) }));

export function CartBadge({ initial, href, label = "Cart" }: { initial: number; href: string; label?: string }) {
  const count = useCartCount((s) => s.count) ?? initial;
  return (
    <Link href={href} className="relative inline-flex size-10 items-center justify-center rounded-full hover:bg-black/5" aria-label={`${label}, ${count} item${count === 1 ? "" : "s"}`}>
      <ShoppingBag className="size-5" aria-hidden />
      {count > 0 ? <span className="absolute top-0.5 right-0.5 grid min-w-[1.15rem] place-items-center rounded-full bg-sf-primary px-1 text-[10px] leading-[1.15rem] font-bold text-sf-on-primary">{count > 99 ? "99+" : count}</span> : null}
    </Link>
  );
}

const previewOnly = () => toast.info("This works on your live store. The editor preview is for layout only.");

export function AddToCartButton({ variantId, quantity = 1, disabled, mode, className, label = "Add to cart", style, onAdded, cartHref }: { variantId: string | null; quantity?: number; disabled?: boolean; mode: SfMode; className?: string; label?: string; style: string; onAdded?: () => void; cartHref?: string }) {
  const [pending, start] = useTransition();
  const setCount = useCartCount((s) => s.set);
  const router = useRouter();
  return (
    <button
      type="button"
      className={cn("sf-btn sf-btn-primary", className)}
      data-style={style}
      disabled={disabled || pending || !variantId}
      aria-busy={pending || undefined}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (mode === "editor") return previewOnly();
        if (!variantId) return;
        start(async () => {
          const res = await addToCartAction(variantId, quantity);
          if (res.ok) {
            setCount(res.data.count);
            toast.success("Added to your cart", cartHref ? { action: { label: "View cart", onClick: () => router.push(cartHref) } } : undefined);
            onAdded?.();
          } else toast.error(res.error.message);
        });
      }}
    >
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {label}
    </button>
  );
}

export function WishlistButton({ productId, initial, mode, className }: { productId: string; initial: boolean; mode: SfMode; className?: string }) {
  const [saved, setSaved] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
      disabled={pending}
      className={cn("grid size-9 place-items-center rounded-full bg-sf-surface/90 shadow-sm backdrop-blur transition hover:scale-105", className)}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (mode === "editor") return previewOnly();
        start(async () => {
          const res = await toggleWishlistAction(productId);
          if (res.ok) setSaved(res.data.saved);
          else toast.error(res.error.message);
        });
      }}
    >
      <Heart className={cn("size-4", saved && "fill-sf-sale text-sf-sale")} aria-hidden />
    </button>
  );
}

/* ───────────── Forms ───────────── */

export function NewsletterForm({ buttonLabel, successMessage, mode, style, compact }: { buttonLabel: string; successMessage: string; mode: SfMode; style: string; compact?: boolean }) {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = useId();
  if (done) return <p role="status" className="font-medium">{successMessage}</p>;
  return (
    <form
      className={cn("flex w-full gap-2", compact ? "max-w-sm" : "mx-auto max-w-md flex-col @xl:flex-row")}
      onSubmit={(e) => {
        e.preventDefault();
        if (mode === "editor") return previewOnly();
        start(async () => {
          const res = await newsletterAction(email);
          if (res.ok) setDone(true);
          else setError(res.error.message);
        });
      }}
    >
      <label htmlFor={id} className="sr-only">
        Email address
      </label>
      <input id={id} type="email" required autoComplete="email" placeholder="Your email address" value={email} onChange={(e) => setEmail(e.target.value)} className="sf-input flex-1" aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} />
      <button type="submit" className="sf-btn sf-btn-primary" data-style={style} disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {buttonLabel}
      </button>
      {error ? (
        <p id={`${id}-e`} className="text-sm text-sf-sale" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export function ContactForm({ successMessage, mode, style }: { successMessage: string; mode: SfMode; style: string }) {
  const [done, setDone] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (done) return <p role="status" className="rounded-[var(--sf-radius)] bg-sf-surface p-6 text-center font-medium">{successMessage}</p>;
  return (
    <form
      className="grid gap-4 @xl:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (mode === "editor") return previewOnly();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await contactAction({ name: fd.get("name"), email: fd.get("email"), phone: fd.get("phone"), message: fd.get("message"), website: fd.get("website") });
          if (res.ok) setDone(true);
          else {
            setErrors(res.error.fields ?? {});
            setError(res.error.message);
          }
        });
      }}
    >
      <SfField label="Name" name="name" error={errors.name} required autoComplete="name" />
      <SfField label="Email" name="email" type="email" error={errors.email} required autoComplete="email" />
      <SfField label="Phone (optional)" name="phone" type="tel" error={errors.phone} autoComplete="tel" className="@xl:col-span-2" />
      <div className="@xl:col-span-2">
        <label className="mb-1.5 block text-[0.9em] font-medium" htmlFor="cf-message">
          Message
        </label>
        <textarea id="cf-message" name="message" required rows={5} className="sf-input" aria-invalid={!!errors.message} />
        {errors.message ? <p className="mt-1 text-sm text-sf-sale">{errors.message}</p> : null}
      </div>
      {/* Honeypot: hidden from people, filled by bots. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {error && !Object.keys(errors).length ? <p className="text-sm text-sf-sale @xl:col-span-2" role="alert">{error}</p> : null}
      <div className="@xl:col-span-2">
        <button type="submit" className="sf-btn sf-btn-primary" data-style={style} disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Send message
        </button>
      </div>
    </form>
  );
}

export function SfField({ label, name, error, className, ...rest }: { label: string; name: string; error?: string; className?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className={className}>
      <label className="mb-1.5 block text-[0.9em] font-medium" htmlFor={id}>
        {label}
      </label>
      <input id={id} name={name} className="sf-input" aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} {...rest} />
      {error ? (
        <p id={`${id}-e`} className="mt-1 text-sm text-sf-sale">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/* ───────────── Motion & media ───────────── */

export function Countdown({ endsAt, expiredText, hideWhenExpired, children }: { endsAt: string; expiredText: string; hideWhenExpired: boolean; children?: React.ReactNode }) {
  const end = Date.parse(endsAt);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // First tick is deferred so server and client render the same placeholder (no hydration mismatch).
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  if (!Number.isFinite(end)) return null;
  if (now === null) return <div className="h-20" aria-hidden />;
  const left = Math.max(0, end - now);
  if (left === 0) return hideWhenExpired ? null : <p className="text-[1.1em] font-medium">{expiredText}</p>;
  const parts = [
    ["Days", Math.floor(left / 86400000)],
    ["Hours", Math.floor(left / 3600000) % 24],
    ["Minutes", Math.floor(left / 60000) % 60],
    ["Seconds", Math.floor(left / 1000) % 60],
  ] as const;
  return (
    <>
      <div className="flex justify-center gap-3 @xl:gap-5" role="timer" aria-live="off">
        {parts.map(([label, v]) => (
          <div key={label} className="min-w-16 rounded-[var(--sf-radius)] bg-sf-surface px-3 py-3 text-center text-sf-text shadow-sm @xl:min-w-20">
            <div className="sf-heading text-[1.8em] tabular-nums">{String(v).padStart(2, "0")}</div>
            <div className="text-[0.72em] tracking-wider uppercase opacity-60">{label}</div>
          </div>
        ))}
      </div>
      {children}
    </>
  );
}

export function Slideshow({ count, autoplay, intervalSeconds, children }: { count: number; autoplay: boolean; intervalSeconds: number; children: React.ReactNode[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!autoplay || paused || count < 2) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const t = setInterval(() => setI((x) => (x + 1) % count), intervalSeconds * 1000);
    return () => clearInterval(t);
  }, [autoplay, paused, count, intervalSeconds]);
  return (
    <div className="relative" aria-roledescription="carousel" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)} onBlurCapture={() => setPaused(false)}>
      {children.map((c, idx) => (
        <div key={idx} aria-roledescription="slide" aria-label={`Slide ${idx + 1} of ${count}`} aria-hidden={idx !== i} className={cn("transition-opacity duration-700", idx === i ? "relative opacity-100" : "pointer-events-none absolute inset-0 opacity-0")}>
          {c}
        </div>
      ))}
      {count > 1 ? (
        <>
          <button type="button" className="absolute top-1/2 left-3 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/80 text-black shadow backdrop-blur hover:bg-white" aria-label="Previous slide" onClick={() => setI((x) => (x - 1 + count) % count)}>
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <button type="button" className="absolute top-1/2 right-3 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/80 text-black shadow backdrop-blur hover:bg-white" aria-label="Next slide" onClick={() => setI((x) => (x + 1) % count)}>
            <ChevronRight className="size-5" aria-hidden />
          </button>
          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2">
            {Array.from({ length: count }, (_, idx) => (
              <button key={idx} type="button" aria-label={`Go to slide ${idx + 1}`} aria-current={idx === i} onClick={() => setI(idx)} className={cn("h-2 rounded-full bg-white/90 transition-all", idx === i ? "w-6" : "w-2 opacity-60")} />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function Rotator({ items, rotate }: { items: React.ReactNode[]; rotate: boolean }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!rotate || items.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % items.length), 4500);
    return () => clearInterval(t);
  }, [rotate, items.length]);
  return <div aria-live="polite">{items[i] ?? null}</div>;
}

export function ScrollRow({ children, label }: { children: React.ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const by = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: "smooth" });
  return (
    <div className="relative">
      <div ref={ref} className="sf-scrollbar-none -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 pb-2" role="region" aria-label={label} tabIndex={0}>
        {children}
      </div>
      <div className="mt-4 hidden justify-end gap-2 @3xl:flex">
        <button type="button" onClick={() => by(-1)} className="grid size-10 place-items-center rounded-full border border-sf-border hover:bg-sf-surface" aria-label="Scroll left">
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <button type="button" onClick={() => by(1)} className="grid size-10 place-items-center rounded-full border border-sf-border hover:bg-sf-surface" aria-label="Scroll right">
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/* ───────────── Header pieces ───────────── */

export function MobileMenu({ links, storeName, children }: { links: { label: string; href: string; children: { label: string; href: string }[] }[]; storeName: string; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <button type="button" className="inline-flex size-10 items-center justify-center rounded-full hover:bg-black/5 @4xl:hidden" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
        <Menu className="size-5" aria-hidden />
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 @4xl:hidden" role="dialog" aria-modal="true" aria-label={`${storeName} menu`}>
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <nav className="animate-fade-in absolute inset-y-0 left-0 flex w-[min(86vw,360px)] flex-col bg-sf-bg text-sf-text shadow-xl">
            <div className="flex items-center justify-between border-b border-sf-border px-4 py-3">
              <span className="sf-heading text-[1.1em]">{storeName}</span>
              <button type="button" className="grid size-9 place-items-center rounded-full hover:bg-black/5" aria-label="Close menu" onClick={() => setOpen(false)}>
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <ul className="flex-1 overflow-y-auto p-2" onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}>
              {links.map((l) => (
                <li key={l.href + l.label}>
                  <Link href={l.href} className="block rounded-lg px-3 py-3 font-medium hover:bg-black/5">
                    {l.label}
                  </Link>
                  {l.children.length ? (
                    <ul className="mb-2 ml-3 border-l border-sf-border pl-2">
                      {l.children.map((c) => (
                        <li key={c.href + c.label}>
                          <Link href={c.href} className="block rounded-lg px-3 py-2 text-[0.95em] opacity-80 hover:bg-black/5">
                            {c.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
            {children ? <div className="border-t border-sf-border p-4">{children}</div> : null}
          </nav>
        </div>
      ) : null}
    </>
  );
}

type Suggestion = { name: string; slug: string; image: string | null; price: number };

export function SearchBox({ base, mode, wide, autoFocus }: { base: string; mode: SfMode; wide?: boolean; autoFocus?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [fetched, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const searchable = mode !== "editor" && q.trim().length >= 2;
  const items = searchable ? fetched : [];
  useEffect(() => {
    if (!searchable) return;
    const t = setTimeout(async () => {
      const res = await suggestAction(q);
      if (res.ok) {
        setItems(res.data);
        setActive(-1);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [q, searchable]);
  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };
  return (
    <form
      role="search"
      className={cn("relative", wide ? "w-full" : "w-full max-w-xs")}
      onSubmit={(e) => {
        e.preventDefault();
        if (mode === "editor") return previewOnly();
        if (active >= 0 && items[active]) return go(`${base}/products/${items[active].slug}`);
        if (q.trim()) go(`${base}/search?q=${encodeURIComponent(q.trim())}`);
      }}
    >
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 opacity-50" aria-hidden />
      <input
        type="search"
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, items.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, -1));
          } else if (e.key === "Escape") setOpen(false);
        }}
        placeholder="Search products"
        aria-label="Search products"
        role="combobox"
        aria-expanded={open && items.length > 0}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        className="sf-input !h-10 !rounded-full pl-9"
      />
      {open && items.length ? (
        <ul id={listId} role="listbox" className="absolute top-full right-0 left-0 z-40 mt-2 overflow-hidden rounded-[var(--sf-radius)] border border-sf-border bg-sf-surface text-sf-text shadow-xl">
          {items.map((it, idx) => (
            <li key={it.slug} id={`${listId}-${idx}`} role="option" aria-selected={idx === active}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => go(`${base}/products/${it.slug}`)} className={cn("flex w-full items-center gap-3 px-3 py-2 text-left text-[0.92em] hover:bg-black/5", idx === active && "bg-black/5")}>
                <span className="relative size-10 shrink-0 overflow-hidden rounded bg-black/5">{it.image ? <Image src={it.image} alt="" fill sizes="40px" className="object-cover" /> : null}</span>
                <span className="min-w-0 flex-1 truncate">{it.name}</span>
                <span className="tabular-nums opacity-70">{formatMoney(it.price)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}
