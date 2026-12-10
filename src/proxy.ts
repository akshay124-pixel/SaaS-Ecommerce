import { NextResponse, type NextRequest } from "next/server";
import { classifyHost, encodeSiteKey, platformAliases, type SiteKey } from "@/lib/tenancy/hostname";
import { STORE_SLUG_RE } from "@/lib/security/slug";

/**
 * Tenant routing. Every storefront request is rewritten to the internal `/sf/<siteKey>/…`
 * segment:
 *   platform host  /store/<slug>/…   → /sf/p.<slug>/…   (development & fallback URLs)
 *   <slug>.<platform-domain>/…       → /sf/d.<slug>/…
 *   verified custom domain /…        → /sf/h.<host>/…   (verification is enforced on lookup)
 *
 * The resolved key is also sent to the app in the `x-cos-site` request header, overwriting any
 * client-supplied value, so server actions never trust a store id sent by the browser.
 * Authorisation is NOT done here; every page, action and route handler checks it itself.
 */
const SITE_HEADER = "x-cos-site";
const PLATFORM = (process.env.PLATFORM_DOMAIN ?? "localhost:3000").toLowerCase();
const PLATFORM_ALIASES = platformAliases(process.env);

/** Paths served by the platform even on store hosts (static assets, media, health, cron). */
const PASSTHROUGH = /^\/(?:_next\/|api\/media\/file\/|api\/health|api\/cron\/|favicon\.ico$)/;

function forward(req: NextRequest, key: SiteKey | null, rewritePath?: string) {
  const headers = new Headers(req.headers);
  headers.delete(SITE_HEADER);
  if (key) headers.set(SITE_HEADER, encodeSiteKey(key));
  if (!rewritePath) return NextResponse.next({ request: { headers } });
  const url = req.nextUrl.clone();
  url.pathname = rewritePath;
  return NextResponse.rewrite(url, { request: { headers } });
}

const notFound = () => new NextResponse("Not found", { status: 404, headers: { "content-type": "text/plain" } });

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // The internal segment is never addressable directly.
  if (pathname === "/sf" || pathname.startsWith("/sf/")) return notFound();

  const host = req.headers.get("host") ?? "";
  const kind = classifyHost(host, PLATFORM, PLATFORM_ALIASES);

  if (kind.kind === "platform") {
    const m = pathname.match(/^\/store\/([^/]+)(\/.*)?$/);
    if (m) {
      const slug = m[1].toLowerCase();
      if (!STORE_SLUG_RE.test(slug)) return notFound();
      const key: SiteKey = { mode: "path", slug };
      return forward(req, key, `/sf/${encodeSiteKey(key)}${m[2] && m[2] !== "/" ? m[2] : ""}`);
    }
    return forward(req, null);
  }

  if (PASSTHROUGH.test(pathname)) return forward(req, null);
  const key: SiteKey = kind.kind === "subdomain" ? { mode: "subdomain", slug: kind.slug } : { mode: "custom", host: kind.host };
  if (key.mode === "subdomain" && !STORE_SLUG_RE.test(key.slug)) return notFound();
  return forward(req, key, `/sf/${encodeSiteKey(key)}${pathname === "/" ? "" : pathname}`);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
