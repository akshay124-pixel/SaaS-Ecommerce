import Image from "next/image";
import Link from "next/link";
import { ImageIcon, Star } from "lucide-react";
import { cn } from "@/lib/ui/cn";
import { formatMoney, discountPercent } from "@/lib/money";
import type { SectionStyle } from "@/features/builder/fields";
import { sfHref, isExternal, type SfCtx } from "./context";

const PAD: Record<SectionStyle["paddingTop"], string> = { none: "0", sm: "1.5rem", md: "2.75rem", lg: "4.5rem", xl: "7rem" };

/** Wraps every section: colours, spacing, width, entrance animation and device visibility. */
export function SectionShell({ style, children, className, id, as: Tag = "section", label }: { style?: SectionStyle; children: React.ReactNode; className?: string; id?: string; as?: "section" | "div"; label?: string }) {
  const s = style;
  return (
    <Tag
      id={id}
      aria-label={label || undefined}
      data-anim={s && s.animation !== "none" ? s.animation : undefined}
      className={cn(s?.hideOnMobile && "@max-3xl:hidden", s?.hideOnDesktop && "@3xl:hidden", className)}
      style={{ background: s?.background || undefined, color: s?.textColor || undefined, paddingTop: s ? `clamp(0px, calc(${PAD[s.paddingTop]} * 0.7), ${PAD[s.paddingTop]})` : undefined, paddingBottom: s ? `clamp(0px, calc(${PAD[s.paddingBottom]} * 0.7), ${PAD[s.paddingBottom]})` : undefined }}
    >
      {s?.width === "full" ? children : <div className={cn("sf-container", s?.width === "narrow" && "sf-container-narrow")}>{children}</div>}
    </Tag>
  );
}

export function SectionHeading({ eyebrow, heading, body, align = "left", action, className }: { eyebrow?: string; heading?: string; body?: string; align?: "left" | "center" | "right"; action?: React.ReactNode; className?: string }) {
  if (!eyebrow && !heading && !body && !action) return null;
  const center = align === "center";
  return (
    <div className={cn("mb-8 flex flex-col gap-3 @3xl:mb-10", center ? "items-center text-center" : align === "right" ? "items-end text-right" : "@3xl:flex-row @3xl:items-end @3xl:justify-between", className)}>
      <div className={cn("max-w-2xl", center && "mx-auto")}>
        {eyebrow ? <p className="mb-2 text-[0.78em] font-semibold tracking-[0.14em] uppercase opacity-70">{eyebrow}</p> : null}
        {heading ? <h2 className="sf-heading text-[1.75em] @3xl:text-[2.2em]">{heading}</h2> : null}
        {body ? <p className="mt-3 text-[1.02em] whitespace-pre-line opacity-75">{body}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function SfLink({ ctx, href, className, children, ...rest }: { ctx: Pick<SfCtx, "base">; href: string; className?: string; children: React.ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  const url = sfHref(ctx, href);
  if (isExternal(url)) {
    return (
      <a href={url} className={className} rel="noopener noreferrer" target={url.startsWith("http") ? "_blank" : undefined} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link href={url} className={className} {...rest}>
      {children}
    </Link>
  );
}

export function SfButton({ ctx, link, variant = "primary", className }: { ctx: SfCtx; link: { label: string; href: string }; variant?: "primary" | "secondary"; className?: string }) {
  if (!link?.label || !link.href) return null;
  return (
    <SfLink ctx={ctx} href={link.href} className={cn("sf-btn", variant === "primary" ? "sf-btn-primary" : "sf-btn-secondary", className)} data-style={ctx.theme.buttons.style}>
      {link.label}
    </SfLink>
  );
}

/** Image with a neutral placeholder when the merchant hasn't chosen one yet. */
export function SfImage({ src, alt, className, sizes = "100vw", priority, editorHint }: { src: string | null | undefined; alt: string; className?: string; sizes?: string; priority?: boolean; editorHint?: boolean }) {
  if (!src) {
    return (
      <div className={cn("relative flex items-center justify-center overflow-hidden bg-[color-mix(in_oklab,var(--sf-text)_7%,var(--sf-surface))] text-[color-mix(in_oklab,var(--sf-text)_35%,transparent)]", className)} role={alt ? "img" : undefined} aria-label={alt || undefined}>
        {editorHint === false ? null : <ImageIcon className="size-8" aria-hidden />}
        {editorHint ? <span className="absolute bottom-3 text-xs font-medium">Add an image in the editor</span> : null}
      </div>
    );
  }
  return (
    <div className={cn("relative overflow-hidden", className)}>
      <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />
    </div>
  );
}

export function Price({ price, priceMax, mrp, className, size = "md" }: { price: number; priceMax?: number; mrp?: number; className?: string; size?: "sm" | "md" | "lg" }) {
  const off = mrp ? discountPercent(mrp, price) : 0;
  return (
    <div className={cn("flex flex-wrap items-baseline gap-x-2 gap-y-0.5", className)}>
      <span className={cn("font-semibold tabular-nums", size === "lg" ? "text-[1.5em]" : size === "sm" ? "text-[0.92em]" : "text-[1em]", off > 0 && "text-sf-sale")}>
        {priceMax && priceMax > price ? `From ${formatMoney(price)}` : formatMoney(price)}
      </span>
      {off > 0 ? (
        <>
          <s className="text-[0.85em] tabular-nums opacity-55">
            <span className="sr-only">Original price </span>
            {formatMoney(mrp!)}
          </s>
          <span className="text-[0.78em] font-semibold text-sf-sale">{off}% off</span>
        </>
      ) : null}
    </div>
  );
}

export function Stars({ value, count, className }: { value: number; count?: number; className?: string }) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <div className="flex" role="img" aria-label={`Rated ${value.toFixed(1)} out of 5`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Star key={i} className={cn("size-[0.9em]", i <= rounded ? "fill-current" : i - 0.5 === rounded ? "fill-current opacity-60" : "opacity-30")} aria-hidden />
        ))}
      </div>
      {count !== undefined ? <span className="text-[0.8em] opacity-60">({count})</span> : null}
    </div>
  );
}
