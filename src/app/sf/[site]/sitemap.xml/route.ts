import { decodeSiteKey, siteBasePath } from "@/lib/tenancy/hostname";
import { resolveStore, loadPublishedContent, sitemapEntries } from "@/server/services/storefront.service";
import { canonical } from "../_lib";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Per-store sitemap: home, live pages, categories, collections and active products. */
export async function GET(_req: Request, { params }: { params: Promise<{ site: string }> }) {
  const { site } = await params;
  const key = decodeSiteKey(site);
  const store = key ? await resolveStore(key) : null;
  if (!key || !store?.open) return new Response("Not found", { status: 404 });
  const base = siteBasePath(key);
  const [content, { products, cats, cols }] = await Promise.all([loadPublishedContent(store), sitemapEntries(store.id)]);
  const urls: { loc: string; lastmod?: Date }[] = [{ loc: canonical(store, base, "") || "/" }, { loc: canonical(store, base, "/shop") }];
  for (const p of content?.pages ?? []) if (p.status === "live" && p.type !== "home") urls.push({ loc: canonical(store, base, `/pages/${p.slug}`) });
  for (const c of cats) urls.push({ loc: canonical(store, base, `/categories/${c.slug}`), lastmod: c.updatedAt });
  for (const c of cols) urls.push({ loc: canonical(store, base, `/collections/${c.slug}`), lastmod: c.updatedAt });
  for (const p of products) urls.push({ loc: canonical(store, base, `/products/${p.slug}`), lastmod: p.updatedAt });
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${new Date(u.lastmod).toISOString()}</lastmod>` : ""}</url>`)
    .join("\n")}\n</urlset>\n`;
  return new Response(body, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=600" } });
}
