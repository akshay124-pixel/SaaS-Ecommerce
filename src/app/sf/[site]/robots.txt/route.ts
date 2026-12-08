import { decodeSiteKey, siteBasePath } from "@/lib/tenancy/hostname";
import { resolveStore } from "@/server/services/storefront.service";
import { canonical } from "../_lib";

export async function GET(_req: Request, { params }: { params: Promise<{ site: string }> }) {
  const { site } = await params;
  const key = decodeSiteKey(site);
  const store = key ? await resolveStore(key) : null;
  if (!key || !store) return new Response("Not found", { status: 404 });
  const base = siteBasePath(key);
  const lines = store.open
    ? ["User-agent: *", `Disallow: ${base}/cart`, `Disallow: ${base}/checkout`, `Disallow: ${base}/account`, `Disallow: ${base}/order/`, `Disallow: ${base}/wishlist`, "", `Sitemap: ${canonical(store, base, "/sitemap.xml")}`]
    : ["User-agent: *", "Disallow: /"];
  return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
