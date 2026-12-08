/**
 * URL safety for merchant-configured links (buttons, menus, social links) and redirects.
 * Only http(s), mailto, tel and site-relative paths are allowed; javascript:, data: and
 * protocol-relative URLs are rejected.
 */
export function isSafeHref(href: string): boolean {
  const v = href.trim();
  if (!v) return false;
  if (v.startsWith("/")) return !v.startsWith("//") && !v.startsWith("/\\");
  if (v.startsWith("#")) return true;
  try {
    const u = new URL(v);
    return ["http:", "https:", "mailto:", "tel:"].includes(u.protocol);
  } catch {
    return false;
  }
}

/** Returns a same-origin relative path or the fallback (prevents open redirects). */
export function safeRedirectPath(next: string | null | undefined, fallback = "/"): string {
  if (!next) return fallback;
  const v = next.trim();
  if (!v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\") || /[\r\n]/.test(v)) return fallback;
  return v;
}

const VIDEO_HOSTS = ["www.youtube.com", "youtube.com", "youtu.be", "vimeo.com", "player.vimeo.com", "res.cloudinary.com"];

/** Converts approved video URLs into privacy-friendly embed URLs; returns null otherwise. */
export function toVideoEmbed(raw: string): { kind: "iframe" | "file"; src: string } | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || !VIDEO_HOSTS.includes(u.hostname)) return null;
    if (u.hostname === "youtu.be") {
      const id = u.pathname.slice(1);
      return /^[\w-]{6,20}$/.test(id) ? { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${id}` } : null;
    }
    if (u.hostname.endsWith("youtube.com")) {
      const id = u.searchParams.get("v") ?? u.pathname.split("/embed/")[1];
      return id && /^[\w-]{6,20}$/.test(id) ? { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${id}` } : null;
    }
    if (u.hostname.endsWith("vimeo.com")) {
      const id = u.pathname.split("/").filter(Boolean).pop();
      return id && /^\d+$/.test(id) ? { kind: "iframe", src: `https://player.vimeo.com/video/${id}` } : null;
    }
    if (u.hostname === "res.cloudinary.com" && /\.(mp4|webm)$/i.test(u.pathname)) return { kind: "file", src: u.toString() };
    return null;
  } catch {
    return null;
  }
}

/**
 * CSRF defence for cookie-authenticated route handlers (server actions already check this).
 * A state-changing request must carry an Origin (or Referer) whose host equals the request host.
 */
export function isSameOriginRequest(req: Request): boolean {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const origin = req.headers.get("origin") ?? req.headers.get("referer");
  if (!host || !origin) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
