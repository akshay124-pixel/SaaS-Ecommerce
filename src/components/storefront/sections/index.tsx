import Link from "next/link";
import { Award, Clock, Gift, Leaf, MessageCircle, Phone, RefreshCw, ShieldCheck, Star, Truck, Wallet } from "lucide-react";
import { cn } from "@/lib/ui/cn";
import { getSection } from "@/features/builder/sections";
import type { SectionInstance } from "@/features/builder/site-schema";
import type { SectionStyle, ImageValue, LinkValue } from "@/features/builder/fields";
import { toVideoEmbed } from "@/lib/security/url";
import type { SectionData } from "@/server/services/storefront.service";
import { SectionShell, SectionHeading, SfButton, SfImage, SfLink, Stars } from "../primitives";
import { ProductCard, ProductGrid } from "../product-card";
import { ContactForm, Countdown, NewsletterForm, Rotator, ScrollRow, Slideshow } from "../client";
import { Instagram, Facebook, Youtube, XLogo } from "../brand-icons";
import { RATIO_CLASS } from "../theme";
import type { SfCtx } from "../context";

/* eslint-disable @typescript-eslint/no-explicit-any -- settings are validated by the section schema before rendering */
type Props = { s: any; ctx: SfCtx; data?: SectionData; wished: string[]; id: string };

const HEIGHT: Record<string, string> = { sm: "min-h-[340px]", md: "min-h-[460px]", lg: "min-h-[600px]", screen: "min-h-[min(100svh,920px)]" };
const ALIGN_TEXT: Record<string, string> = { left: "text-left items-start", center: "text-center items-center", right: "text-right items-end" };
const VALIGN: Record<string, string> = { top: "justify-start", center: "justify-center", bottom: "justify-end" };

function Empty({ ctx, children }: { ctx: SfCtx; children: React.ReactNode }) {
  if (ctx.mode !== "editor") return null;
  return <div className="rounded-[var(--sf-radius)] border border-dashed border-sf-border p-8 text-center text-[0.9em] opacity-70">{children}</div>;
}

function AnnouncementBar({ s, ctx }: Props) {
  const msgs = (s.messages as { text: string; link: LinkValue }[]).filter((m) => m.text);
  if (!msgs.length) return <Empty ctx={ctx}>Add an announcement message</Empty>;
  return (
    <div className="px-4 py-2.5 text-center text-[0.83em] font-medium" style={{ background: s.background || "var(--sf-primary)", color: s.textColor || "var(--sf-on-primary)" }}>
      <Rotator
        rotate={s.rotate}
        items={msgs.map((m, i) =>
          m.link?.href ? (
            <SfLink key={i} ctx={ctx} href={m.link.href} className="underline-offset-4 hover:underline">
              {m.text}
              {m.link.label ? <span className="ml-2 underline">{m.link.label}</span> : null}
            </SfLink>
          ) : (
            <span key={i}>{m.text}</span>
          ),
        )}
      />
    </div>
  );
}

function NavigationMenu({ s, ctx }: Props) {
  const links = (s.links as LinkValue[]).filter((l) => l.label && l.href);
  if (!links.length) return <Empty ctx={ctx}>Add links to this menu</Empty>;
  return (
    <SectionShell style={s.style}>
      {s.heading ? <h2 className="sf-heading mb-4 text-center text-[1.3em]">{s.heading}</h2> : null}
      <nav aria-label={s.heading || "Quick links"} className={cn("flex flex-wrap gap-2", s.align === "center" ? "justify-center" : s.align === "right" ? "justify-end" : "justify-start")}>
        {links.map((l, i) => (
          <SfLink key={i} ctx={ctx} href={l.href} className={cn(s.variant === "pills" && "rounded-full border border-sf-border px-4 py-2 text-[0.9em] hover:bg-sf-surface", s.variant === "underline" && "sf-link-underline px-2 py-1 text-[0.95em]", s.variant === "buttons" && "sf-btn sf-btn-primary")} data-style={ctx.theme.buttons.style}>
            {l.label}
          </SfLink>
        ))}
      </nav>
    </SectionShell>
  );
}

function HeroBanner({ s, ctx, id }: Props) {
  const img = s.image as ImageValue;
  const mob = s.mobileImage as ImageValue;
  const text = (dark: boolean) => (
    <div className={cn("flex max-w-2xl flex-col gap-4", ALIGN_TEXT[s.align], s.align === "center" && "mx-auto", s.align === "right" && "ml-auto")}>
      {s.eyebrow ? <p className={cn("text-[0.8em] font-semibold tracking-[0.18em] uppercase", dark ? "text-white/85" : "opacity-70")}>{s.eyebrow}</p> : null}
      {s.heading ? <h1 className={cn("sf-heading text-[2.3em] text-balance @3xl:text-[3.4em] @6xl:text-[4em]", dark && "text-white")}>{s.heading}</h1> : null}
      {s.body ? <p className={cn("max-w-xl text-[1.08em] text-pretty", dark ? "text-white/90" : "opacity-75")}>{s.body}</p> : null}
      {s.primaryButton?.label || s.secondaryButton?.label ? (
        <div className={cn("mt-2 flex flex-wrap gap-3", s.align === "center" && "justify-center", s.align === "right" && "justify-end")}>
          <SfButton ctx={ctx} link={s.primaryButton} />
          <SfButton ctx={ctx} link={s.secondaryButton} variant="secondary" className={dark ? "text-white" : undefined} />
        </div>
      ) : null}
    </div>
  );
  if (s.layout === "split") {
    return (
      <SectionShell style={s.style} id={id}>
        <div className="grid items-stretch @3xl:grid-cols-2">
          <div className={cn("flex flex-col px-5 py-14 @3xl:px-12 @5xl:px-20", VALIGN[s.verticalAlign])}>{text(false)}</div>
          <SfImage src={img.url} alt={img.alt} className={cn("@max-3xl:aspect-[4/3]", HEIGHT[s.height])} priority sizes="(min-width: 768px) 50vw, 100vw" editorHint={ctx.mode === "editor"} />
        </div>
      </SectionShell>
    );
  }
  if (s.layout === "stacked") {
    return (
      <SectionShell style={s.style} id={id}>
        <div className="sf-container py-12 @3xl:py-16">{text(false)}</div>
        <SfImage src={img.url} alt={img.alt} className={cn("aspect-[16/9] w-full @3xl:aspect-[21/9]")} priority editorHint={ctx.mode === "editor"} />
      </SectionShell>
    );
  }
  return (
    <SectionShell style={s.style} id={id}>
      <div className={cn("relative isolate flex overflow-hidden", HEIGHT[s.height])}>
        <SfImage src={img.url} alt={img.alt} className={cn("absolute inset-0 -z-10", mob.url && "@max-3xl:hidden")} priority editorHint={ctx.mode === "editor"} />
        {mob.url ? <SfImage src={mob.url} alt={mob.alt || img.alt} className="absolute inset-0 -z-10 @3xl:hidden" priority /> : null}
        <div className="absolute inset-0 -z-10 bg-black" style={{ opacity: img.url ? s.overlayOpacity / 100 : 0 }} aria-hidden />
        <div className={cn("sf-container flex flex-col py-16 @3xl:py-24", VALIGN[s.verticalAlign])}>{text(Boolean(img.url))}</div>
      </div>
    </SectionShell>
  );
}

function HeroSlideshow({ s, ctx, id }: Props) {
  const slides = s.slides as { heading: string; body: string; image: ImageValue; button: LinkValue; align: string }[];
  if (!slides.length) return <Empty ctx={ctx}>Add slides to this slideshow</Empty>;
  return (
    <SectionShell style={s.style} id={id} label="Featured">
      <Slideshow count={slides.length} autoplay={s.autoplay && ctx.mode !== "editor"} intervalSeconds={s.intervalSeconds}>
        {slides.map((sl, i) => (
          <div key={i} className={cn("relative isolate flex overflow-hidden", HEIGHT[s.height])}>
            <SfImage src={sl.image.url} alt={sl.image.alt} className="absolute inset-0 -z-10" priority={i === 0} editorHint={ctx.mode === "editor"} />
            <div className="absolute inset-0 -z-10 bg-black" style={{ opacity: sl.image.url ? s.overlayOpacity / 100 : 0 }} aria-hidden />
            <div className={cn("sf-container flex flex-col justify-center py-16", ALIGN_TEXT[sl.align])}>
              <div className={cn("flex max-w-2xl flex-col gap-4", ALIGN_TEXT[sl.align], sl.align === "center" && "mx-auto", sl.image.url && "text-white")}>
                {sl.heading ? <h2 className="sf-heading text-[2.1em] text-balance @3xl:text-[3.2em]">{sl.heading}</h2> : null}
                {sl.body ? <p className="max-w-xl text-[1.05em] opacity-90">{sl.body}</p> : null}
                <SfButton ctx={ctx} link={sl.button} className="mt-2" />
              </div>
            </div>
          </div>
        ))}
      </Slideshow>
    </SectionShell>
  );
}

function ProductsSection({ s, ctx, data, wished, id }: Props) {
  const products = data?.kind === "products" ? data.products : [];
  if (!products.length) {
    if (ctx.mode !== "editor") return null;
    return (
      <SectionShell style={s.style} id={id}>
        <SectionHeading eyebrow={s.eyebrow} heading={s.heading} body={s.body} align={s.align} />
        <Empty ctx={ctx}>{s.source === "manual" ? "Choose products for this section" : s.source === "collection" ? "Choose a collection with products" : "Products appear here once you add active products"}</Empty>
      </SectionShell>
    );
  }
  const viewAll = s.viewAll?.label && s.viewAll?.href ? <SfLink ctx={ctx} href={s.viewAll.href} className="sf-link-underline shrink-0 text-[0.92em] font-medium">{s.viewAll.label} →</SfLink> : null;
  return (
    <SectionShell style={s.style} id={id}>
      <SectionHeading eyebrow={s.eyebrow} heading={s.heading} body={s.body} align={s.align} action={s.align === "left" ? viewAll : null} />
      {s.layout === "carousel" ? (
        <ScrollRow label={s.heading || "Products"}>
          {products.map((p) => (
            <div key={p.id} className="w-[46%] shrink-0 snap-start @3xl:w-[31%]" style={{ ["--w" as string]: `${100 / s.columns}%` }}>
              <div className="@5xl:w-full">
                <ProductCard product={p} ctx={ctx} wished={wished.includes(p.id)} />
              </div>
            </div>
          ))}
        </ScrollRow>
      ) : (
        <ProductGrid products={products} ctx={ctx} columns={s.columns} wished={wished} />
      )}
      {s.align !== "left" && viewAll ? <div className="mt-8 text-center">{viewAll}</div> : null}
    </SectionShell>
  );
}

function FeaturedCollection({ s, ctx, data, wished, id }: Props) {
  const col = data?.kind === "collection" ? data.collection : null;
  if (!col) return <Empty ctx={ctx}>Choose a collection to feature</Empty>;
  const products = data?.kind === "collection" ? data.products : [];
  const href = s.button?.href || `/collections/${col.slug}`;
  return (
    <SectionShell style={s.style} id={id}>
      <div className={cn("grid gap-8", s.showImage && col.image && "@4xl:grid-cols-[minmax(0,1fr)_2fr]")}>
        <div className="flex flex-col gap-4">
          {s.showImage && col.image ? <SfImage src={col.image} alt={col.name} className="aspect-[4/5] rounded-[var(--sf-radius)]" sizes="(min-width: 1024px) 33vw, 100vw" /> : null}
          <h2 className="sf-heading text-[1.9em]">{s.heading || col.name}</h2>
          {s.body || col.description ? <p className="opacity-75">{s.body || col.description}</p> : null}
          {s.button?.label ? <SfButton ctx={ctx} link={{ label: s.button.label, href }} className="self-start" /> : null}
        </div>
        {products.length ? <ProductGrid products={products} ctx={ctx} columns={s.showImage && col.image ? 3 : 4} wished={wished} /> : <Empty ctx={ctx}>This collection has no active products yet</Empty>}
      </div>
    </SectionShell>
  );
}

function CategoryGrid({ s, ctx, data, id }: Props) {
  const cats = data?.kind === "categories" ? data.categories : [];
  if (!cats.length) {
    if (ctx.mode !== "editor") return null;
    return (
      <SectionShell style={s.style} id={id}>
        <Empty ctx={ctx}>Create categories to show them here</Empty>
      </SectionShell>
    );
  }
  const cols = { 2: "@3xl:grid-cols-2", 3: "@3xl:grid-cols-3", 4: "@3xl:grid-cols-4", 5: "@3xl:grid-cols-4 @5xl:grid-cols-5", 6: "@3xl:grid-cols-4 @5xl:grid-cols-6" }[s.columns as 2 | 3 | 4 | 5 | 6];
  return (
    <SectionShell style={s.style} id={id}>
      <SectionHeading heading={s.heading} body={s.body} align={s.align} />
      <ul className={cn("grid gap-4", s.tileStyle === "circle" ? "grid-cols-3 @xl:grid-cols-4" : "grid-cols-2", cols)}>
        {cats.map((c) => (
          <li key={c.id}>
            <Link href={`${ctx.base}/categories/${c.slug}`} className="group block text-center">
              {s.tileStyle === "text" ? (
                <span className="block rounded-[var(--sf-radius)] border border-sf-border bg-sf-surface px-4 py-6 font-medium transition group-hover:border-sf-primary">{c.name}</span>
              ) : s.tileStyle === "circle" ? (
                <>
                  <SfImage src={c.image} alt="" className="mx-auto aspect-square w-full max-w-32 rounded-full ring-sf-primary transition group-hover:ring-2" sizes="128px" />
                  <span className="mt-2 block text-[0.9em] font-medium">{c.name}</span>
                </>
              ) : (
                <div className="relative overflow-hidden rounded-[var(--sf-radius)]">
                  <SfImage src={c.image} alt="" className="aspect-[4/5] transition duration-700 group-hover:scale-[1.04]" sizes="(min-width: 768px) 25vw, 50vw" />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-4 pt-10 text-left">
                    <span className="sf-heading text-[1.15em] text-white">{c.name}</span>
                  </div>
                </div>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

function CollectionList({ s, ctx, data, id }: Props) {
  const cols = data?.kind === "collections" ? data.collections : [];
  if (!cols.length) return <Empty ctx={ctx}>Create collections to show them here</Empty>;
  return (
    <SectionShell style={s.style} id={id}>
      <SectionHeading heading={s.heading} align="center" />
      <ul className={cn("grid gap-6", s.columns === 2 ? "@3xl:grid-cols-2" : s.columns === 4 ? "@3xl:grid-cols-2 @5xl:grid-cols-4" : "@3xl:grid-cols-3")}>
        {cols.map((c) => (
          <li key={c.id}>
            <Link href={`${ctx.base}/collections/${c.slug}`} className="group block">
              <SfImage src={c.image} alt="" className="aspect-[4/5] rounded-[var(--sf-radius)]" sizes="(min-width: 768px) 33vw, 100vw" />
              <h3 className="sf-heading mt-4 text-[1.3em]">{c.name}</h3>
              {c.description ? <p className="mt-1 line-clamp-2 text-[0.92em] opacity-70">{c.description}</p> : null}
              <span className="sf-link-underline mt-2 inline-block text-[0.9em] font-medium">Shop now →</span>
            </Link>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

function RichText({ s, ctx, id }: Props) {
  if (!s.heading && !s.html) return <Empty ctx={ctx}>Add a heading or text</Empty>;
  return (
    <SectionShell style={s.style} id={id}>
      <div className={cn("flex flex-col gap-4", ALIGN_TEXT[s.align])}>
        {s.eyebrow ? <p className="text-[0.78em] font-semibold tracking-[0.14em] uppercase opacity-70">{s.eyebrow}</p> : null}
        {s.heading ? <h2 className="sf-heading text-[1.8em] @3xl:text-[2.2em]">{s.heading}</h2> : null}
        {/* Stored HTML is sanitised on save (server) and in the editor (client). */}
        {s.html ? <div className="prose-content w-full text-[1.02em] opacity-85" dangerouslySetInnerHTML={{ __html: s.html }} /> : null}
        <SfButton ctx={ctx} link={s.button} className="mt-2" />
      </div>
    </SectionShell>
  );
}

function SplitImageText({ s, ctx, id }: Props) {
  return (
    <SectionShell style={s.style} id={id}>
      <div className="grid items-center gap-8 @3xl:grid-cols-2 @3xl:gap-14">
        <SfImage src={s.image.url} alt={s.image.alt} className={cn("rounded-[var(--sf-radius)]", RATIO_CLASS[s.imageRatio as "square"], s.imagePosition === "right" && "@3xl:order-2")} sizes="(min-width: 768px) 50vw, 100vw" editorHint={ctx.mode === "editor"} />
        <div className="flex flex-col items-start gap-4">
          {s.eyebrow ? <p className="text-[0.78em] font-semibold tracking-[0.14em] uppercase opacity-70">{s.eyebrow}</p> : null}
          {s.heading ? <h2 className="sf-heading text-[1.9em] @3xl:text-[2.4em]">{s.heading}</h2> : null}
          {s.body ? <p className="text-[1.05em] whitespace-pre-line opacity-80">{s.body}</p> : null}
          <SfButton ctx={ctx} link={s.button} className="mt-2" />
        </div>
      </div>
    </SectionShell>
  );
}

function BrandStory({ s, ctx, id }: Props) {
  const hasImg = Boolean(s.image?.url);
  return (
    <SectionShell style={{ ...(s.style as SectionStyle), width: "full" }} id={id}>
      <div className={cn("relative isolate overflow-hidden", hasImg && "text-white")}>
        {hasImg ? (
          <>
            <SfImage src={s.image.url} alt={s.image.alt} className="absolute inset-0 -z-10" />
            <div className="absolute inset-0 -z-10 bg-black/50" aria-hidden />
          </>
        ) : null}
        <div className="sf-container sf-container-narrow flex flex-col items-center gap-5 py-6 text-center @3xl:py-10">
          {s.eyebrow ? <p className="text-[0.78em] font-semibold tracking-[0.18em] uppercase opacity-75">{s.eyebrow}</p> : null}
          {s.statement ? <blockquote className="sf-heading text-[1.7em] leading-snug text-balance @3xl:text-[2.4em]">{s.statement}</blockquote> : null}
          {s.attribution ? <p className="opacity-75">— {s.attribution}</p> : null}
          <SfButton ctx={ctx} link={s.button} variant={hasImg ? "secondary" : "primary"} />
        </div>
      </div>
    </SectionShell>
  );
}

function PromoBanner({ s, ctx, id }: Props) {
  const image = s.variant === "image" && s.image?.url;
  return (
    <SectionShell style={s.style} id={id}>
      <div
        className={cn("relative isolate flex flex-col gap-3 overflow-hidden rounded-[var(--sf-radius)] px-6 py-12 @3xl:px-14 @3xl:py-16", ALIGN_TEXT[s.align], s.variant === "outline" && "border-2 border-sf-primary", s.variant === "solid" && "bg-sf-secondary text-sf-on-secondary", image && "text-white")}
      >
        {image ? (
          <>
            <SfImage src={s.image.url} alt={s.image.alt} className="absolute inset-0 -z-10" />
            <div className="absolute inset-0 -z-10 bg-black/45" aria-hidden />
          </>
        ) : null}
        {s.eyebrow ? <p className="text-[0.78em] font-bold tracking-[0.16em] uppercase opacity-85">{s.eyebrow}</p> : null}
        {s.heading ? <h2 className="sf-heading max-w-3xl text-[1.9em] text-balance @3xl:text-[2.6em]">{s.heading}</h2> : null}
        {s.body ? <p className="max-w-2xl opacity-90">{s.body}</p> : null}
        <SfButton ctx={ctx} link={s.button} variant={s.variant === "solid" || image ? "secondary" : "primary"} className="mt-3" />
      </div>
    </SectionShell>
  );
}

function ImageOverlay({ s, ctx, id }: Props) {
  const pos: Record<string, string> = { "top-left": "justify-start items-start text-left", center: "justify-center items-center text-center", "bottom-left": "justify-end items-start text-left", "bottom-right": "justify-end items-end text-right" };
  return (
    <SectionShell style={s.style} id={id}>
      <div className={cn("relative isolate flex flex-col overflow-hidden rounded-[var(--sf-radius)] p-6 @3xl:p-12", HEIGHT[s.height], pos[s.position], s.image?.url && "text-white")}>
        <SfImage src={s.image?.url} alt={s.image?.alt ?? ""} className="absolute inset-0 -z-10" editorHint={ctx.mode === "editor"} />
        <div className="absolute inset-0 -z-10 bg-black" style={{ opacity: s.image?.url ? s.overlayOpacity / 100 : 0 }} aria-hidden />
        <div className="flex max-w-xl flex-col gap-3">
          {s.heading ? <h2 className="sf-heading text-[1.9em] @3xl:text-[2.5em]">{s.heading}</h2> : null}
          {s.body ? <p className="opacity-90">{s.body}</p> : null}
          <SfButton ctx={ctx} link={s.button} className="mt-2 self-start" />
        </div>
      </div>
    </SectionShell>
  );
}

const BENEFIT_ICONS = { truck: Truck, refresh: RefreshCw, shield: ShieldCheck, wallet: Wallet, gift: Gift, star: Star, leaf: Leaf, clock: Clock, phone: Phone, award: Award } as const;

function Benefits({ s, ctx, id }: Props) {
  const items = s.items as { icon: keyof typeof BENEFIT_ICONS; title: string; text: string }[];
  if (!items.length) return <Empty ctx={ctx}>Add benefits</Empty>;
  return (
    <SectionShell style={s.style} id={id}>
      {s.heading ? <SectionHeading heading={s.heading} align="center" /> : null}
      <ul className={cn("grid gap-4", items.length >= 4 ? "grid-cols-2 @4xl:grid-cols-4" : "grid-cols-1 @xl:grid-cols-3", s.layout === "row" && "@3xl:divide-x @3xl:divide-sf-border")}>
        {items.map((b, i) => {
          const Icon = BENEFIT_ICONS[b.icon] ?? Star;
          return (
            <li key={i} className={cn("flex gap-3", s.layout === "cards" ? "flex-col rounded-[var(--sf-radius)] bg-sf-surface p-5" : "items-start px-2 @3xl:justify-center @3xl:px-6")}>
              <Icon className="size-6 shrink-0 text-sf-primary" aria-hidden />
              <div>
                <p className="font-semibold">{b.title}</p>
                {b.text ? <p className="mt-0.5 text-[0.9em] opacity-70">{b.text}</p> : null}
              </div>
            </li>
          );
        })}
      </ul>
    </SectionShell>
  );
}

function Testimonials({ s, ctx, id }: Props) {
  const items = (s.items as { quote: string; name: string; detail: string; rating: number }[]).filter((t) => t.quote && t.name);
  // Never shows invented quotes: an empty section renders nothing on the live store.
  if (!items.length) return <Empty ctx={ctx}>Add real quotes from your customers. This section stays hidden until you do.</Empty>;
  return (
    <SectionShell style={s.style} id={id}>
      <SectionHeading heading={s.heading} align="center" />
      <ul className="grid gap-5 @3xl:grid-cols-2 @5xl:grid-cols-3">
        {items.map((t, i) => (
          <li key={i}>
            <figure className="flex h-full flex-col gap-4 rounded-[var(--sf-radius)] bg-sf-surface p-6">
              {t.rating > 0 ? <Stars value={t.rating} className="text-sf-secondary" /> : null}
              <blockquote className="flex-1 text-[1.02em] leading-relaxed">“{t.quote}”</blockquote>
              <figcaption className="text-[0.9em]">
                <span className="font-semibold">{t.name}</span>
                {t.detail ? <span className="opacity-60"> · {t.detail}</span> : null}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

function Faq({ s, ctx, id }: Props) {
  const items = (s.items as { question: string; answer: string }[]).filter((q) => q.question);
  if (!items.length) return <Empty ctx={ctx}>Add questions and answers</Empty>;
  return (
    <SectionShell style={s.style} id={id}>
      <SectionHeading heading={s.heading} body={s.body} align="center" />
      <div className="divide-y divide-sf-border border-y border-sf-border">
        {items.map((q, i) => (
          <details key={i} className="group py-1">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium [&::-webkit-details-marker]:hidden">
              {q.question}
              <span className="text-[1.3em] leading-none transition group-open:rotate-45" aria-hidden>
                +
              </span>
            </summary>
            <p className="pb-5 whitespace-pre-line opacity-75">{q.answer}</p>
          </details>
        ))}
      </div>
    </SectionShell>
  );
}

function ImageGallery({ s, ctx, id }: Props) {
  const images = (s.images as { image: ImageValue; link: string; caption: string }[]).filter((x) => x.image?.url);
  if (!images.length) return <Empty ctx={ctx}>Add images to the gallery</Empty>;
  const gap = { none: "gap-0", sm: "gap-2", md: "gap-5" }[s.gap as "sm"];
  const cols = { 2: "@3xl:grid-cols-2", 3: "@3xl:grid-cols-3", 4: "@3xl:grid-cols-4", 5: "@3xl:grid-cols-5", 6: "@3xl:grid-cols-6" }[s.columns as 3];
  return (
    <SectionShell style={s.style} id={id}>
      {s.heading ? <SectionHeading heading={s.heading} align="center" /> : null}
      <ul className={cn("grid grid-cols-2", gap, cols)}>
        {images.map((g, i) => {
          const inner = (
            <figure>
              <SfImage src={g.image.url} alt={g.image.alt || g.caption} className={cn(RATIO_CLASS[s.ratio as "square"], s.gap !== "none" && "rounded-[var(--sf-radius)]")} sizes="(min-width: 768px) 33vw, 50vw" />
              {g.caption ? <figcaption className="mt-2 text-[0.88em] opacity-70">{g.caption}</figcaption> : null}
            </figure>
          );
          return <li key={i}>{g.link ? <SfLink ctx={ctx} href={g.link}>{inner}</SfLink> : inner}</li>;
        })}
      </ul>
    </SectionShell>
  );
}

function Video({ s, ctx, id }: Props) {
  const embed = s.url ? toVideoEmbed(s.url) : null;
  if (!embed) return <Empty ctx={ctx}>{s.url ? "This video link isn't supported. Use YouTube, Vimeo or a Cloudinary video." : "Add a video link"}</Empty>;
  return (
    <SectionShell style={s.style} id={id}>
      <SectionHeading heading={s.heading} body={s.body} align="center" />
      <div className="overflow-hidden rounded-[var(--sf-radius)] bg-black" style={{ aspectRatio: s.aspect }}>
        {embed.kind === "iframe" ? (
          <iframe src={embed.src} title={s.heading || "Video"} className="size-full" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
        ) : (
          <video src={embed.src} controls playsInline preload="metadata" className="size-full object-cover" />
        )}
      </div>
    </SectionShell>
  );
}

function CountdownSection({ s, ctx, id }: Props) {
  if (!s.endsAt) return <Empty ctx={ctx}>Set an end date to show the countdown</Empty>;
  return (
    <SectionShell style={s.style} id={id}>
      <div className="flex flex-col items-center gap-5 text-center">
        {s.heading ? <h2 className="sf-heading text-[1.8em]">{s.heading}</h2> : null}
        {s.body ? <p className="max-w-xl opacity-75">{s.body}</p> : null}
        <Countdown endsAt={s.endsAt} expiredText={s.expiredText} hideWhenExpired={s.hideWhenExpired && ctx.mode !== "editor"}>
          <SfButton ctx={ctx} link={s.button} className="mt-5" />
        </Countdown>
      </div>
    </SectionShell>
  );
}

function Newsletter({ s, ctx, id }: Props) {
  return (
    <SectionShell style={s.style} id={id}>
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 text-center">
        {s.heading ? <h2 className="sf-heading text-[1.8em]">{s.heading}</h2> : null}
        {s.body ? <p className="opacity-75">{s.body}</p> : null}
        <NewsletterForm buttonLabel={s.buttonLabel} successMessage={s.successMessage} mode={ctx.mode} style={ctx.theme.buttons.style} />
        <p className="text-[0.78em] opacity-55">You can unsubscribe at any time.</p>
      </div>
    </SectionShell>
  );
}

function ContactSection({ s, ctx, id }: Props) {
  const c = ctx.store.contact;
  return (
    <SectionShell style={s.style} id={id}>
      <SectionHeading heading={s.heading} body={s.body} align="center" />
      {s.showContactDetails && (c.email || c.phone || c.address) ? (
        <ul className="mb-8 flex flex-wrap justify-center gap-x-8 gap-y-2 text-[0.95em] opacity-80">
          {c.email ? <li><a className="sf-link-underline" href={`mailto:${c.email}`}>{c.email}</a></li> : null}
          {c.phone ? <li><a className="sf-link-underline" href={`tel:${c.phone}`}>{c.phone}</a></li> : null}
          {c.address ? <li>{c.address}</li> : null}
        </ul>
      ) : null}
      <ContactForm successMessage={s.successMessage} mode={ctx.mode} style={ctx.theme.buttons.style} />
    </SectionShell>
  );
}

function SocialLinks({ s, ctx, id }: Props) {
  const so = ctx.store.social;
  const items = [
    { href: so.instagram, label: "Instagram", Icon: Instagram },
    { href: so.facebook, label: "Facebook", Icon: Facebook },
    { href: so.youtube, label: "YouTube", Icon: Youtube },
    { href: so.x, label: "X", Icon: XLogo },
  ].filter((x) => x.href);
  if (!items.length) return <Empty ctx={ctx}>Add social profiles in Settings → Social media</Empty>;
  return (
    <SectionShell style={s.style} id={id}>
      <div className={cn("flex flex-col gap-4", ALIGN_TEXT[s.align])}>
        {s.heading ? <h2 className="sf-heading text-[1.4em]">{s.heading}</h2> : null}
        <ul className="flex gap-3">
          {items.map(({ href, label, Icon }) => (
            <li key={label}>
              <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className="grid size-11 place-items-center rounded-full border border-sf-border hover:bg-sf-surface">
                <Icon className="size-5" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </SectionShell>
  );
}

function WhatsAppButton({ s, ctx }: Props) {
  const num = ctx.store.contact.whatsapp.replace(/\D/g, "");
  if (!num) return <Empty ctx={ctx}>Add your WhatsApp number in Settings → Business to show this button</Empty>;
  const href = `https://wa.me/${num}?text=${encodeURIComponent(s.message || "")}`;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cn("z-40 flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-[0.9em] font-semibold text-white shadow-lg transition hover:scale-105", ctx.mode === "editor" ? "absolute bottom-4" : "fixed bottom-5", s.position === "left" ? "left-5" : "right-5")}>
      <MessageCircle className="size-5" aria-hidden />
      {s.label}
    </a>
  );
}

function Spacer({ s }: Props) {
  return (
    <div aria-hidden style={{ background: s.background || undefined }}>
      <div className="@3xl:hidden" style={{ height: s.mobileHeight }} />
      <div className="hidden @3xl:block" style={{ height: s.height }} />
    </div>
  );
}

function Divider({ s }: Props) {
  const pad = { sm: "py-3", md: "py-7", lg: "py-12" }[s.spacing as "sm"];
  return (
    <div className={cn(pad, s.width !== "full" && "sf-container", s.width === "narrow" && "sf-container-narrow")}>
      <hr style={{ borderTopWidth: s.thickness, borderColor: s.color || "var(--sf-border)" }} />
    </div>
  );
}

const RENDERERS: Record<string, (p: Props) => React.ReactNode> = {
  "announcement-bar": AnnouncementBar,
  "navigation-menu": NavigationMenu,
  "hero-banner": HeroBanner,
  "hero-slideshow": HeroSlideshow,
  "featured-products": ProductsSection,
  "best-sellers": ProductsSection,
  "new-arrivals": ProductsSection,
  "product-carousel": ProductsSection,
  "featured-collection": FeaturedCollection,
  "category-grid": CategoryGrid,
  "collection-list": CollectionList,
  "rich-text": RichText,
  "split-image-text": SplitImageText,
  "brand-story": BrandStory,
  "promo-banner": PromoBanner,
  "image-overlay": ImageOverlay,
  benefits: Benefits,
  testimonials: Testimonials,
  faq: Faq,
  "image-gallery": ImageGallery,
  video: Video,
  countdown: CountdownSection,
  newsletter: Newsletter,
  "contact-form": ContactSection,
  "social-links": SocialLinks,
  "whatsapp-button": WhatsAppButton,
  spacer: Spacer,
  divider: Divider,
};

export const RENDERED_SECTION_TYPES = Object.keys(RENDERERS);

/** Renders one section instance. Settings are re-validated so a bad value can never crash a page. */
export function SectionView({ section, ctx, data, wished = [] }: { section: SectionInstance; ctx: SfCtx; data?: SectionData; wished?: string[] }) {
  const def = getSection(section.type);
  const Renderer = RENDERERS[section.type];
  if (!def || !Renderer || def.global) return null;
  const parsed = def.schema.safeParse(section.settings);
  const settings = parsed.success ? parsed.data : def.schema.parse(def.defaults);
  return <Renderer s={settings} ctx={ctx} data={data} wished={wished} id={`section-${section.id}`} />;
}
