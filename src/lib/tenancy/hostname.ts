/**
 * Hostname normalisation and classification. Pure and edge-safe (used by proxy.ts).
 */
const HOST_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function normalizeHost(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let h = raw.trim().toLowerCase();
  if (h.includes(",")) return null; // multiple values: reject
  h = h.replace(/\.$/, "");
  if (/[^a-z0-9.:\-\[\]]/.test(h)) return null;
  return h || null;
}

/** Strips port for comparison but keeps it for local platform hosts. */
export function hostWithoutPort(h: string): string {
  if (h.startsWith("[")) return h.slice(0, h.indexOf("]") + 1);
  return h.split(":")[0];
}

/** Validates a merchant-supplied custom domain (no ports, IPs, wildcards or platform hosts). */
export function validateCustomDomain(input: string, platformHost: string): { host: string } | { error: string } {
  const h = normalizeHost(input.replace(/^https?:\/\//, "").split("/")[0]);
  if (!h || h.includes(":")) return { error: "Enter a domain like shop.example.com" };
  if (!HOST_RE.test(h)) return { error: "Enter a valid domain like shop.example.com" };
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) return { error: "IP addresses are not supported" };
  const base = hostWithoutPort(platformHost);
  if (h === base || h.endsWith("." + base)) return { error: "Platform domains cannot be connected as custom domains" };
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal"))
    return { error: "This domain cannot be used" };
  return { host: h };
}

export type HostKind =
  | { kind: "platform" }
  | { kind: "subdomain"; slug: string }
  | { kind: "custom"; host: string };

/** Accepts a bare host or a URL ("https://app.example.com/") and returns the normalised host. */
export function hostFromConfig(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return normalizeHost(raw.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split(/[/?#]/)[0]);
}

/**
 * Hosts that always serve the platform app (never a storefront): the configured platform domain,
 * the APP_URL host and the deployment's own Vercel hostnames (production, branch and per-deployment
 * URLs, provided by Vercel as system env vars). Only PLATFORM_DOMAIN gets store subdomains.
 */
export function platformAliases(e: Record<string, string | undefined>): string[] {
  return [e.PLATFORM_DOMAIN, e.APP_URL, e.VERCEL_PROJECT_PRODUCTION_URL, e.VERCEL_BRANCH_URL, e.VERCEL_URL]
    .map(hostFromConfig)
    .filter((h): h is string => Boolean(h));
}

export function classifyHost(host: string, platformHost: string, aliases: readonly string[] = []): HostKind {
  const h = normalizeHost(host);
  const p = hostFromConfig(platformHost) ?? "localhost:3000";
  if (!h) return { kind: "platform" };
  if (h === p || h === `www.${p}`) return { kind: "platform" };
  if (aliases.some((a) => a === h || hostWithoutPort(a) === hostWithoutPort(h))) return { kind: "platform" };
  const hp = hostWithoutPort(h);
  const pp = hostWithoutPort(p);
  if (hp === pp || hp === "127.0.0.1" || hp === "localhost") return { kind: "platform" };
  // Subdomain of platform: exactly one label deep.
  const suffix = "." + p;
  if (h.endsWith(suffix)) {
    const label = h.slice(0, -suffix.length);
    if (/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(label) && label !== "www") return { kind: "subdomain", slug: label };
    return { kind: "platform" };
  }
  return { kind: "custom", host: hostWithoutPort(h) };
}

/** Site key encoded in the internal storefront route segment `/sf/[site]`. */
export type SiteKey =
  | { mode: "path"; slug: string }
  | { mode: "subdomain"; slug: string }
  | { mode: "custom"; host: string };

export function encodeSiteKey(k: SiteKey): string {
  if (k.mode === "path") return `p.${k.slug}`;
  if (k.mode === "subdomain") return `d.${k.slug}`;
  return `h.${k.host}`;
}

export function decodeSiteKey(raw: string): SiteKey | null {
  const v = decodeURIComponent(raw);
  const kind = v.slice(0, 2);
  const rest = v.slice(2);
  if (!rest) return null;
  if (kind === "p." && /^[a-z0-9-]{3,40}$/.test(rest)) return { mode: "path", slug: rest };
  if (kind === "d." && /^[a-z0-9-]{3,40}$/.test(rest)) return { mode: "subdomain", slug: rest };
  if (kind === "h." && HOST_RE.test(rest)) return { mode: "custom", host: rest };
  return null;
}

/** Public base path for storefront links. */
export function siteBasePath(k: SiteKey): string {
  return k.mode === "path" ? `/store/${k.slug}` : "";
}
