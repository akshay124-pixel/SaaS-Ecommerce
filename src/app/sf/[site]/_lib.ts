import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { decodeSiteKey, siteBasePath } from "@/lib/tenancy/hostname";
import { cookies } from "next/headers";
import { resolveStore, loadPublishedContent, loadDraftContent, cachedSectionData, resolveSectionData, type PublicStore } from "@/server/services/storefront.service";
import { verifyPreviewToken } from "@/server/services/site.service";
import { previewCookieName } from "@/lib/tenancy/preview";
import { getCurrentCustomer, getGuestToken } from "@/server/auth/session";
import { cartCount, wishlistIds, type CartOwner } from "@/server/services/cart.service";
import { getTheme } from "@/features/themes/registry";
import { resolveThemeSettings } from "@/features/themes/settings";
import { normalizeGlobal, type SiteContent, type SitePage } from "@/features/builder/site-schema";
import type { SfCtx } from "@/components/storefront/context";
import { env } from "@/lib/env";

/** Resolves the store for a request (memoised per request). */
export const loadSite = cache(async (siteParam: string) => {
  const key = decodeSiteKey(siteParam);
  if (!key) notFound();
  const store = await resolveStore(key);
  if (!store) notFound();
  const base = siteBasePath(key);
  // Draft preview: a signed, store-scoped, expiring token in a cookie set by /api/preview.
  // Works before the first publish; suspended/archived stores are never previewable.
  if (store.status === "DRAFT" || store.status === "PUBLISHED" || store.status === "UNPUBLISHED") {
    const token = (await cookies()).get(previewCookieName(store.id))?.value;
    if (token && verifyPreviewToken(token, store.id)) {
      const draft = await loadDraftContent(store.id);
      if (draft) return { key, store: { ...store, open: true }, content: draft, base, preview: true as boolean };
    }
  }
  const content = store.open ? await loadPublishedContent(store) : null;
  return { key, store, content, base, preview: false as boolean };
});

export function buildCtx(store: PublicStore, content: SiteContent, base: string, mode: SfCtx["mode"] = "live"): SfCtx {
  const theme = resolveThemeSettings(getTheme(content.themeId).defaults, content.themeSettings);
  return {
    base,
    mode,
    theme,
    navigation: content.navigation,
    policies: content.pages.filter((p) => p.type === "policy" && p.status === "live").map((p) => ({ slug: p.slug, title: p.title })),
    store: { id: store.id, name: store.name, logoUrl: store.logoUrl, open: store.open, contact: store.contact, social: store.social, reviewsEnabled: store.reviewsEnabled },
  };
}

export function globalsOf(content: SiteContent) {
  return { header: normalizeGlobal("header", content.globals?.header), footer: normalizeGlobal("footer", content.globals?.footer) };
}

/** Like loadSite, but 404s unless the store is open with published content. */
export const requireOpenSite = cache(async (siteParam: string) => {
  const s = await loadSite(siteParam);
  if (!s.store.open || !s.content) notFound();
  return { ...s, content: s.content, ctx: buildCtx(s.store, s.content, s.base, s.preview ? "preview" : "live") };
});

export async function cartOwner(storeId: string, createGuest = false): Promise<CartOwner> {
  const c = await getCurrentCustomer(storeId);
  return { storeId, customerId: c?.id ?? null, guestToken: await getGuestToken(storeId, createGuest) };
}

export async function headerState(storeId: string) {
  const [customer, owner] = await Promise.all([getCurrentCustomer(storeId), cartOwner(storeId)]);
  const [count, wished] = await Promise.all([cartCount(owner), wishlistIds(owner)]);
  return { customer, count, wished };
}

export async function pageSectionData(store: PublicStore, page: SitePage, preview = false) {
  const sections = page.sections.filter((s) => s.enabled);
  // Draft content changes on every save, so preview data is never cached.
  const data = preview ? await resolveSectionData(store.id, sections) : await cachedSectionData(store.id, `v:${store.activeVersionId}:${page.id}`, sections);
  return { sections, data };
}

/** Absolute canonical URL for SEO (primary verified domain, else the platform path/subdomain URL). */
export function canonical(store: PublicStore, base: string, path: string) {
  if (store.primaryDomain) return `https://${store.primaryDomain}${path}`;
  return `${env.APP_URL}${base}${path}`;
}

/** For account pages: the signed-in customer, or a redirect to the store's sign-in page. */
export async function requireCustomerPage(siteParam: string, returnPath: string) {
  const s = await requireOpenSite(siteParam);
  const customer = await getCurrentCustomer(s.store.id);
  if (!customer) redirect(`${s.base}/account/login?next=${encodeURIComponent(`${s.base}${returnPath}`)}`);
  return { ...s, customer };
}

/** Only same-store relative paths are accepted as post-login destinations. */
export function safeNext(next: string | undefined, base: string): string {
  const fallback = `${base}/account`;
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  if (base && !(next === base || next.startsWith(`${base}/`))) return fallback;
  return next;
}

/** Customer-only and transactional pages are never indexed. */
export const privateMeta = { robots: { index: false, follow: false } } as const;
