/** Store slugs double as subdomains, so they follow DNS label rules. */
export const RESERVED_STORE_SLUGS = new Set([
  "www", "app", "api", "admin", "platform", "merchant", "merchants", "store", "stores", "shop",
  "dashboard", "login", "logout", "register", "signup", "signin", "auth", "account", "accounts",
  "billing", "pricing", "features", "themes", "contact", "support", "help", "docs", "blog", "status",
  "mail", "email", "smtp", "ftp", "cdn", "static", "assets", "media", "images", "img", "files",
  "dev", "test", "staging", "preview", "sandbox", "demo", "root", "system", "security", "legal",
  "terms", "privacy", "onboarding", "commerceos", "official", "sf", "_next", "health", "cron",
]);

/** Page slugs that would collide with built-in storefront routes. */
export const RESERVED_PAGE_SLUGS = new Set([
  "shop", "product", "products", "collections", "collection", "category", "search", "cart",
  "wishlist", "checkout", "account", "login", "register", "orders", "order", "api", "sitemap.xml",
  "robots.txt", "pages",
]);

export function slugify(input: string, max = 60): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
}

export const STORE_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

export function validateStoreSlug(slug: string): string | null {
  if (!STORE_SLUG_RE.test(slug)) {
    return "Use 3–40 lowercase letters, numbers or hyphens, starting and ending with a letter or number";
  }
  if (slug.includes("--")) return "Consecutive hyphens are not allowed";
  if (RESERVED_STORE_SLUGS.has(slug)) return "This name is reserved. Please choose another";
  return null;
}

export const RESOURCE_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
