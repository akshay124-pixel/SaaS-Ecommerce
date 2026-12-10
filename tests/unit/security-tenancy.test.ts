import { describe, expect, it } from "vitest";
import { classifyHost, platformAliases, normalizeHost, validateCustomDomain, decodeSiteKey, encodeSiteKey, siteBasePath } from "@/lib/tenancy/hostname";
import { validateStoreSlug, slugify } from "@/lib/security/slug";
import { isSafeHref, safeRedirectPath, toVideoEmbed } from "@/lib/security/url";
import { csvCell, parseCsv, toCsv } from "@/lib/security/csv";
import { sanitizeRichText } from "@/lib/security/sanitize";
import { isHexColor, contrastRatio } from "@/lib/security/css";
import { detectImage } from "@/lib/media/detect";

describe("host classification", () => {
  const P = "commerceos.app";
  it("separates platform, subdomain and custom hosts", () => {
    expect(classifyHost("commerceos.app", P)).toEqual({ kind: "platform" });
    expect(classifyHost("www.commerceos.app", P)).toEqual({ kind: "platform" });
    expect(classifyHost("aalam.commerceos.app", P)).toEqual({ kind: "subdomain", slug: "aalam" });
    expect(classifyHost("a.b.commerceos.app", P)).toEqual({ kind: "platform" });
    expect(classifyHost("shop.example.com", P)).toEqual({ kind: "custom", host: "shop.example.com" });
    expect(classifyHost("localhost:3000", "localhost:3000")).toEqual({ kind: "platform" });
    expect(classifyHost("127.0.0.1:3000", "localhost:3000")).toEqual({ kind: "platform" });
    // Deployment hostnames (Vercel system env) and APP_URL serve the platform, not a storefront.
    const A = platformAliases({ PLATFORM_DOMAIN: "https://commerceos.app/", APP_URL: "https://app-x.vercel.app", VERCEL_URL: "app-git-abc.vercel.app" });
    expect(A).toEqual(["commerceos.app", "app-x.vercel.app", "app-git-abc.vercel.app"]);
    expect(classifyHost("app-x.vercel.app", P, A)).toEqual({ kind: "platform" });
    expect(classifyHost("app-git-abc.vercel.app", P, A)).toEqual({ kind: "platform" });
    expect(classifyHost("evil.app-x.vercel.app", P, A)).toEqual({ kind: "custom", host: "evil.app-x.vercel.app" });
    expect(classifyHost("other.vercel.app", P, A)).toEqual({ kind: "custom", host: "other.vercel.app" });
    expect(classifyHost("aalam.commerceos.app", "https://commerceos.app", A)).toEqual({ kind: "subdomain", slug: "aalam" });
  });
  it("rejects malformed hosts", () => {
    expect(normalizeHost("evil.com, good.com")).toBeNull();
    expect(normalizeHost("bad host")).toBeNull();
    expect(normalizeHost("Shop.Example.COM.")).toBe("shop.example.com");
  });
  it("validates custom domains", () => {
    expect(validateCustomDomain("https://Shop.Example.com/path", P)).toEqual({ host: "shop.example.com" });
    expect(validateCustomDomain("evil.commerceos.app", P)).toHaveProperty("error");
    expect(validateCustomDomain("10.0.0.1", P)).toHaveProperty("error");
    expect(validateCustomDomain("localhost", P)).toHaveProperty("error");
    expect(validateCustomDomain("shop.example.com:8080", P)).toHaveProperty("error");
  });
  it("round-trips site keys and blocks forged keys", () => {
    expect(decodeSiteKey(encodeSiteKey({ mode: "path", slug: "aalam" }))).toEqual({ mode: "path", slug: "aalam" });
    expect(decodeSiteKey("h.shop.example.com")).toEqual({ mode: "custom", host: "shop.example.com" });
    expect(decodeSiteKey("x.foo")).toBeNull();
    expect(decodeSiteKey("p.../etc")).toBeNull();
    expect(siteBasePath({ mode: "path", slug: "a1b" })).toBe("/store/a1b");
    expect(siteBasePath({ mode: "custom", host: "a.com" })).toBe("");
  });
});

describe("slugs", () => {
  it("validates store slugs and reserved names", () => {
    expect(validateStoreSlug("aalam-boutique")).toBeNull();
    expect(validateStoreSlug("admin")).toMatch(/reserved/);
    expect(validateStoreSlug("a")).not.toBeNull();
    expect(validateStoreSlug("-abc")).not.toBeNull();
    expect(validateStoreSlug("ab--c")).not.toBeNull();
    expect(slugify("Café Délice & Co.")).toBe("cafe-delice-co");
  });
});

describe("URL safety", () => {
  it("blocks script and protocol-relative URLs", () => {
    expect(isSafeHref("javascript:alert(1)")).toBe(false);
    expect(isSafeHref("data:text/html,x")).toBe(false);
    expect(isSafeHref("//evil.com")).toBe(false);
    expect(isSafeHref("/shop")).toBe(true);
    expect(isSafeHref("https://x.com")).toBe(true);
    expect(isSafeHref("mailto:a@b.co")).toBe(true);
  });
  it("prevents open redirects", () => {
    expect(safeRedirectPath("https://evil.com")).toBe("/");
    expect(safeRedirectPath("//evil.com")).toBe("/");
    expect(safeRedirectPath("/\\evil.com")).toBe("/");
    expect(safeRedirectPath("/merchant")).toBe("/merchant");
  });
  it("only embeds approved video hosts", () => {
    expect(toVideoEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ")?.src).toContain("youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(toVideoEmbed("https://evil.com/x.mp4")).toBeNull();
    expect(toVideoEmbed("http://youtube.com/watch?v=abc123")).toBeNull();
  });
});

describe("CSV", () => {
  it("neutralises spreadsheet formulas", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(toCsv(["a"], [["=1"]])).toContain("'=1");
  });
  it("parses quoted CSV", () => {
    expect(parseCsv('a,b\r\n"x,1","y ""q"""\n')).toEqual([["a", "b"], ["x,1", 'y "q"']]);
  });
});

describe("rich text sanitising", () => {
  it("strips scripts, handlers and unsafe links", () => {
    const out = sanitizeRichText('<p onclick="x()">Hi<script>alert(1)</script><a href="javascript:x">l</a><img src=x onerror=y></p>');
    expect(out).not.toMatch(/script|onclick|onerror|javascript|<img/i);
    expect(sanitizeRichText('<a href="https://x.com">x</a>')).toContain('rel="noopener noreferrer nofollow"');
  });
});

describe("theme values & media", () => {
  it("accepts only hex colours", () => {
    expect(isHexColor("#ffffff")).toBe(true);
    expect(isHexColor("red;background:url(x)")).toBe(false);
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
  });
  it("detects images by magic bytes and rejects SVG", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
    expect(detectImage(png)?.mime).toBe("image/png");
    expect(detectImage(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
  });
});
