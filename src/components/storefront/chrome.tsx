import Link from "next/link";
import Image from "next/image";
import { Heart, User, Mail, Phone, MapPin } from "lucide-react";
import { Instagram, Facebook, Youtube, XLogo } from "./brand-icons";
import { cn } from "@/lib/ui/cn";
import { sfHref, type SfCtx } from "./context";
import { CartBadge, MobileMenu, NewsletterForm, SearchBox } from "./client";
import { SfLink } from "./primitives";

type HeaderSettings = { showSearch: boolean; showAccount: boolean; showWishlist: boolean; logoWidth: number; background: string; textColor: string; showStoreName: boolean };
type FooterSettings = { about: string; layout: "columns" | "simple" | "centered"; showNewsletter: boolean; newsletterHeading: string; showSocial: boolean; showContact: boolean; showPolicies: boolean; background: string; textColor: string; copyright: string };

function Brand({ ctx, s, center }: { ctx: SfCtx; s: HeaderSettings; center?: boolean }) {
  return (
    <Link href={ctx.base || "/"} className={cn("flex shrink-0 items-center gap-2.5", center && "justify-center")} aria-label={`${ctx.store.name} home`}>
      {ctx.store.logoUrl ? (
        <span className="relative block h-10" style={{ width: Math.min(s.logoWidth, 220) }}>
          <Image src={ctx.store.logoUrl} alt={s.showStoreName ? "" : ctx.store.name} fill sizes={`${s.logoWidth}px`} className="object-contain object-left" priority />
        </span>
      ) : null}
      {s.showStoreName || !ctx.store.logoUrl ? <span className="sf-heading text-[1.3em] leading-none">{ctx.store.name}</span> : null}
    </Link>
  );
}

export function StoreHeader({ ctx, settings: s, cartCount, customerName }: { ctx: SfCtx; settings: HeaderSettings; cartCount: number; customerName: string | null }) {
  const layout = ctx.theme.header.layout;
  const nav = ctx.navigation.header.map((n) => ({ label: n.label, href: sfHref(ctx, n.href), children: n.children.map((c) => ({ label: c.label, href: sfHref(ctx, c.href) })) }));
  const links = (
    <ul className={cn("hidden items-center gap-1 @4xl:flex", layout === "centered" && "justify-center")}>
      {nav.map((n) => (
        <li key={n.href + n.label} className="group relative">
          <Link href={n.href} className="block rounded-md px-3 py-2 text-[0.93em] font-medium opacity-85 hover:opacity-100">
            {n.label}
          </Link>
          {n.children.length ? (
            <ul className="invisible absolute top-full left-0 z-40 min-w-48 translate-y-1 rounded-[var(--sf-radius)] border border-sf-border bg-sf-surface p-1.5 text-sf-text opacity-0 shadow-xl transition group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
              {n.children.map((c) => (
                <li key={c.href + c.label}>
                  <Link href={c.href} className="block rounded-md px-3 py-2 text-[0.9em] hover:bg-black/5">
                    {c.label}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </ul>
  );
  const icons = (
    <div className="flex items-center justify-end gap-0.5">
      {s.showWishlist ? (
        <Link href={`${ctx.base}/wishlist`} className="hidden size-10 items-center justify-center rounded-full hover:bg-black/5 @xl:inline-flex" aria-label="Wishlist">
          <Heart className="size-5" aria-hidden />
        </Link>
      ) : null}
      {s.showAccount ? (
        <Link href={`${ctx.base}/account`} className="inline-flex size-10 items-center justify-center rounded-full hover:bg-black/5" aria-label={customerName ? `Account (${customerName})` : "Sign in"}>
          <User className="size-5" aria-hidden />
        </Link>
      ) : null}
      <CartBadge initial={cartCount} href={`${ctx.base}/cart`} />
    </div>
  );
  const search = s.showSearch ? <SearchBox base={ctx.base} mode={ctx.mode} wide={layout === "search"} /> : null;
  return (
    <header className={cn("z-30 border-b border-sf-border", ctx.theme.header.sticky && "sticky top-0")} style={{ background: s.background || "var(--sf-bg)", color: s.textColor || undefined }}>
      {layout === "centered" ? (
        <div className="sf-container">
          <div className="grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-2 @4xl:h-20">
            <div className="flex items-center gap-1">
              <MobileMenu links={nav} storeName={ctx.store.name}>{search}</MobileMenu>
              <div className="hidden w-56 @4xl:block">{search}</div>
            </div>
            <Brand ctx={ctx} s={s} center />
            {icons}
          </div>
          <nav aria-label="Main" className="hidden pb-3 @4xl:block">
            {links}
          </nav>
        </div>
      ) : layout === "search" ? (
        <>
          <div className="sf-container flex h-16 items-center gap-3 @4xl:h-[4.5rem] @4xl:gap-6">
            <MobileMenu links={nav} storeName={ctx.store.name} />
            <Brand ctx={ctx} s={s} />
            <div className="hidden flex-1 @3xl:block">{search}</div>
            <div className="ml-auto">{icons}</div>
          </div>
          {s.showSearch ? <div className="sf-container pb-3 @3xl:hidden">{search}</div> : null}
          {nav.length ? (
            <nav aria-label="Main" className="hidden border-t border-sf-border @4xl:block">
              <div className="sf-container">{links}</div>
            </nav>
          ) : null}
        </>
      ) : (
        <div className="sf-container flex h-16 items-center gap-4 @4xl:h-[4.5rem]">
          <MobileMenu links={nav} storeName={ctx.store.name}>{search}</MobileMenu>
          <Brand ctx={ctx} s={s} />
          <nav aria-label="Main" className="ml-4 hidden flex-1 @4xl:block">
            {links}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden w-60 @5xl:block">{search}</div>
            {icons}
          </div>
        </div>
      )}
    </header>
  );
}

export function StoreFooter({ ctx, settings: s }: { ctx: SfCtx; settings: FooterSettings }) {
  const social = [
    { href: ctx.store.social.instagram, label: "Instagram", Icon: Instagram },
    { href: ctx.store.social.facebook, label: "Facebook", Icon: Facebook },
    { href: ctx.store.social.youtube, label: "YouTube", Icon: Youtube },
    { href: ctx.store.social.x, label: "X", Icon: XLogo },
  ].filter((x) => x.href);
  const year = new Date().getFullYear();
  const copyright = s.copyright || `© ${year} ${ctx.store.name}`;
  const policyLinks = s.showPolicies ? ctx.policies.map((p) => ({ label: p.title, href: `/pages/${p.slug}` })) : [];
  const socialRow = s.showSocial && social.length ? (
    <ul className="flex gap-2">
      {social.map(({ href, label, Icon }) => (
        <li key={label}>
          <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className="grid size-9 place-items-center rounded-full border border-current/20 opacity-80 hover:opacity-100">
            <Icon className="size-4" aria-hidden />
          </a>
        </li>
      ))}
    </ul>
  ) : null;
  const contact = s.showContact ? (
    <ul className="space-y-2 text-[0.9em] opacity-80">
      {ctx.store.contact.email ? (
        <li className="flex items-center gap-2">
          <Mail className="size-4 shrink-0" aria-hidden />
          <a href={`mailto:${ctx.store.contact.email}`} className="sf-link-underline">
            {ctx.store.contact.email}
          </a>
        </li>
      ) : null}
      {ctx.store.contact.phone ? (
        <li className="flex items-center gap-2">
          <Phone className="size-4 shrink-0" aria-hidden />
          <a href={`tel:${ctx.store.contact.phone}`} className="sf-link-underline">
            {ctx.store.contact.phone}
          </a>
        </li>
      ) : null}
      {ctx.store.contact.address ? (
        <li className="flex items-start gap-2">
          <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{ctx.store.contact.address}</span>
        </li>
      ) : null}
    </ul>
  ) : null;
  const newsletter = s.showNewsletter ? (
    <div>
      <h3 className="sf-heading mb-3 text-[1.05em]">{s.newsletterHeading}</h3>
      <NewsletterForm buttonLabel="Subscribe" successMessage="Thanks for subscribing!" mode={ctx.mode} style={ctx.theme.buttons.style} compact />
    </div>
  ) : null;

  return (
    <footer className="mt-auto border-t border-sf-border" style={{ background: s.background || "var(--sf-surface)", color: s.textColor || undefined }}>
      {s.layout === "centered" ? (
        <div className="sf-container flex flex-col items-center gap-8 py-14 text-center">
          <p className="sf-heading text-[1.6em]">{ctx.store.name}</p>
          {s.about ? <p className="max-w-xl whitespace-pre-line opacity-75">{s.about}</p> : null}
          {newsletter ? <div className="flex w-full max-w-sm flex-col items-center [&_form]:mx-auto">{newsletter}</div> : null}
          <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-[0.9em]">
            {[...ctx.navigation.footer.flatMap((g) => g.links), ...policyLinks].map((l) => (
              <SfLink key={l.href + l.label} ctx={ctx} href={l.href} className="opacity-75 hover:opacity-100">
                {l.label}
              </SfLink>
            ))}
          </nav>
          {socialRow}
        </div>
      ) : s.layout === "simple" ? (
        <div className="sf-container flex flex-col gap-6 py-10 @3xl:flex-row @3xl:items-center @3xl:justify-between">
          <p className="sf-heading text-[1.2em]">{ctx.store.name}</p>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2 text-[0.9em]">
            {[...ctx.navigation.footer.flatMap((g) => g.links), ...policyLinks].map((l) => (
              <SfLink key={l.href + l.label} ctx={ctx} href={l.href} className="opacity-75 hover:opacity-100">
                {l.label}
              </SfLink>
            ))}
          </nav>
          {socialRow}
        </div>
      ) : (
        <div className="sf-container grid gap-10 py-14 @3xl:grid-cols-2 @5xl:grid-cols-[1.4fr_repeat(var(--cols),1fr)_1.4fr]" style={{ ["--cols" as string]: Math.max(1, ctx.navigation.footer.length + (policyLinks.length ? 1 : 0)) }}>
          <div className="space-y-4">
            <p className="sf-heading text-[1.3em]">{ctx.store.name}</p>
            {s.about ? <p className="max-w-sm text-[0.92em] whitespace-pre-line opacity-75">{s.about}</p> : null}
            {contact}
            {socialRow}
          </div>
          {ctx.navigation.footer.map((g) => (
            <nav key={g.id} aria-label={g.title}>
              <h3 className="mb-3 text-[0.8em] font-semibold tracking-wider uppercase opacity-60">{g.title}</h3>
              <ul className="space-y-2 text-[0.92em]">
                {g.links.map((l) => (
                  <li key={l.id}>
                    <SfLink ctx={ctx} href={l.href} className="opacity-80 hover:opacity-100">
                      {l.label}
                    </SfLink>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
          {policyLinks.length ? (
            <nav aria-label="Policies">
              <h3 className="mb-3 text-[0.8em] font-semibold tracking-wider uppercase opacity-60">Policies</h3>
              <ul className="space-y-2 text-[0.92em]">
                {policyLinks.map((l) => (
                  <li key={l.href}>
                    <SfLink ctx={ctx} href={l.href} className="opacity-80 hover:opacity-100">
                      {l.label}
                    </SfLink>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
          {newsletter}
        </div>
      )}
      <div className="border-t border-sf-border">
        <div className="sf-container flex flex-col gap-1 py-5 text-[0.8em] opacity-60 @3xl:flex-row @3xl:justify-between">
          <span>{copyright}</span>
          <span>Powered by CommerceOS</span>
        </div>
      </div>
    </footer>
  );
}
