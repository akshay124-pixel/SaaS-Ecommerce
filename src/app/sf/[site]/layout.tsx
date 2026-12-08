import type { Metadata } from "next";
import { Store } from "lucide-react";
import { StoreHeader, StoreFooter } from "@/components/storefront/chrome";
import { themeStyle } from "@/components/storefront/theme";
import { loadSite, buildCtx, globalsOf, headerState, canonical } from "./_lib";

type Params = { params: Promise<{ site: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { site } = await params;
  const { store, base, preview } = await loadSite(site);
  return {
    title: { default: store.seo.title || store.name, template: `%s · ${store.name}` },
    description: store.seo.description || store.description || undefined,
    icons: store.faviconUrl ? { icon: store.faviconUrl } : undefined,
    alternates: { canonical: canonical(store, base, "") || undefined },
    openGraph: { siteName: store.name, type: "website" },
    robots: store.open && !preview ? undefined : { index: false, follow: false },
  };
}

export default async function StorefrontLayout({ params, children }: Params & { children: React.ReactNode }) {
  const { site } = await params;
  const { store, content, base, preview } = await loadSite(site);

  if (!store.open || !content) {
    return (
      <div className="grid min-h-dvh place-items-center bg-[#f7f7f5] px-6 text-center text-[#16181d]">
        <div className="max-w-md">
          <div className="mx-auto mb-6 grid size-14 place-items-center rounded-full bg-black/5">
            <Store className="size-6 opacity-60" aria-hidden />
          </div>
          <h1 className="text-2xl font-semibold">{store.name}</h1>
          <p className="mt-3 text-[#5d6370]">{store.status === "DRAFT" ? "This store is getting ready to open. Please check back soon." : "This store is currently unavailable. Please check back later."}</p>
        </div>
      </div>
    );
  }

  const ctx = buildCtx(store, content, base, preview ? "preview" : "live");
  const globals = globalsOf(content);
  const { customer, count } = await headerState(store.id);
  return (
    <div className="sf-root flex min-h-dvh flex-col" style={themeStyle(ctx.theme)} data-motion={ctx.theme.animation === "none" ? "off" : "on"} data-theme={content.themeId}>
      <a href="#sf-main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:text-black">
        Skip to content
      </a>
      {preview ? (
        <div role="status" className="sticky top-0 z-[60] flex items-center justify-center gap-3 bg-[#16181d] px-4 py-1.5 text-xs text-white">
          <span>Preview of unpublished changes. Customers see the published version.</span>
          <a href={`/api/preview?exit=1&store=${store.id}&to=${encodeURIComponent(base || "/")}`} className="underline underline-offset-2">
            Exit preview
          </a>
        </div>
      ) : null}
      <StoreHeader ctx={ctx} settings={globals.header as never} cartCount={count} customerName={customer?.name ?? null} />
      <main id="sf-main" className="flex-1">
        {children}
      </main>
      <StoreFooter ctx={ctx} settings={globals.footer as never} />
    </div>
  );
}
