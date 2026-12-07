import { describe, expect, it } from "vitest";
import { validateSite, makeSection, normalizeSection } from "@/features/builder/site-schema";
import { SECTIONS, getSection, addableSections } from "@/features/builder/sections";
import { initialSite, THEMES } from "@/features/themes/registry";
import { resolveThemeSettings, validateThemeOverrides } from "@/features/themes/settings";
import { resolveRange, zonedDayStart, pctChange } from "@/features/analytics/time";

describe("section registry", () => {
  it("has valid defaults for every section", () => {
    for (const s of SECTIONS) {
      const parsed = s.schema.safeParse(s.defaults);
      expect(parsed.success, `${s.type} defaults`).toBe(true);
      expect(s.schemaVersion).toBeGreaterThanOrEqual(1);
    }
    expect(addableSections().some((s) => s.global)).toBe(false);
    expect(SECTIONS.length).toBeGreaterThanOrEqual(28);
  });
  it("rejects unsafe settings", () => {
    const bad = makeSection("hero-banner");
    (bad.settings as Record<string, unknown>).primaryButton = { label: "x", href: "javascript:alert(1)" };
    expect(normalizeSection(bad).issues.length).toBeGreaterThan(0);
    const img = makeSection("hero-banner");
    (img.settings as Record<string, unknown>).image = { url: "https://evil.com/a.png", alt: "" };
    expect(normalizeSection(img).issues.length).toBeGreaterThan(0);
    const color = makeSection("rich-text");
    (color.settings as { style: Record<string, unknown> }).style.background = "red;}</style><script>";
    expect(normalizeSection(color).issues.length).toBeGreaterThan(0);
  });
  it("rejects unknown section types and global sections on pages", () => {
    expect(normalizeSection({ id: "abcd1", type: "evil", v: 1, enabled: true, settings: {} }).issues[0].message).toMatch(/Unknown/);
    expect(normalizeSection({ id: "abcd2", type: "header", v: 1, enabled: true, settings: {} }).issues[0].message).toMatch(/cannot be added/);
    expect(getSection("footer")?.global).toBe(true);
  });
});

describe("site validation", () => {
  it("accepts the initial site for every theme", () => {
    for (const t of THEMES) {
      const { issues } = validateSite(initialSite(t.id, "Test Store"));
      expect(issues, t.id).toEqual([]);
    }
  });
  it("starts policy pages as drafts with no invented legal content", () => {
    const site = initialSite("minimal", "X");
    const policy = site.pages.find((p) => p.slug === "return-policy")!;
    expect(policy.status).toBe("draft");
    expect((policy.sections[0].settings as { html: string }).html).toBe("");
  });
  it("rejects duplicate slugs, reserved slugs and missing home", () => {
    const site = initialSite("minimal", "X");
    site.pages.push({ ...site.pages[1], id: "pdup1" });
    expect(validateSite(site).issues.some((i) => /Duplicate page URL/.test(i.message))).toBe(true);
    const s2 = initialSite("minimal", "X");
    s2.pages[1].slug = "checkout";
    expect(validateSite(s2).issues.some((i) => /reserved/.test(i.message))).toBe(true);
    const s3 = initialSite("minimal", "X");
    s3.pages = s3.pages.filter((p) => p.type !== "home");
    expect(validateSite(s3).issues.some((i) => /home page/.test(i.message))).toBe(true);
  });
  it("enforces per-page limits like a single announcement bar", () => {
    const site = initialSite("minimal", "X");
    site.pages[0].sections.push(makeSection("announcement-bar"), makeSection("announcement-bar"));
    expect(validateSite(site).issues.some((i) => /Only 1/.test(i.message))).toBe(true);
  });
});

describe("themes", () => {
  it("three genuinely distinct themes", () => {
    expect(THEMES.map((t) => t.id)).toEqual(["atelier", "minimal", "market"]);
    const layouts = new Set(THEMES.map((t) => `${t.defaults.header.layout}/${t.defaults.productCard.layout}/${t.defaults.typography.headingFont}`));
    expect(layouts.size).toBe(3);
  });
  it("merges merchant overrides safely", () => {
    const d = THEMES[1].defaults;
    expect(resolveThemeSettings(d, { colors: { primary: "#ff0000" } }).colors.primary).toBe("#ff0000");
    expect(resolveThemeSettings(d, { colors: { primary: "url(x)" } }).colors.primary).toBe(d.colors.primary);
    expect(validateThemeOverrides(d, { radius: "huge" }).ok).toBe(false);
    expect(resolveThemeSettings(d, JSON.parse('{"__proto__":{"polluted":1}}'))).not.toHaveProperty("polluted");
  });
});

describe("analytics time", () => {
  it("computes store-local day boundaries in UTC", () => {
    expect(zonedDayStart("2026-03-10", "Asia/Kolkata").toISOString()).toBe("2026-03-09T18:30:00.000Z");
    expect(zonedDayStart("2026-03-10", "UTC").toISOString()).toBe("2026-03-10T00:00:00.000Z");
  });
  it("resolves presets with an equal-length previous period", () => {
    const r = resolveRange({ preset: "7d" }, "Asia/Kolkata", new Date("2026-03-10T12:00:00Z"));
    expect(r.from).toBe("2026-03-04");
    expect(r.to).toBe("2026-03-10");
    expect(r.prev.to).toBe("2026-03-03");
    expect(r.prev.from).toBe("2026-02-25");
    expect(pctChange(150, 100)).toBe(50);
    expect(pctChange(5, 0)).toBeNull();
  });
});
