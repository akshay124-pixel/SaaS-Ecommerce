import { z } from "zod";
import { getSection } from "./sections";
import { linkSchema } from "./fields";
import { RESERVED_PAGE_SLUGS, RESOURCE_SLUG_RE } from "@/lib/security/slug";

export const SITE_LIMITS = { pages: 40, sectionsPerPage: 40, navItems: 12, navChildren: 12, footerGroups: 4 };

export const sectionInstanceSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{4,40}$/),
  type: z.string().max(40),
  v: z.number().int().min(1).default(1),
  enabled: z.boolean().default(true),
  settings: z.record(z.string(), z.unknown()).default({}),
});
export type SectionInstance = z.infer<typeof sectionInstanceSchema>;

export const PAGE_TYPES = ["home", "about", "contact", "faq", "policy", "custom"] as const;
export type PageType = (typeof PAGE_TYPES)[number];

export const pageSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{4,40}$/),
  slug: z.string().max(60), // "" for home
  title: z.string().min(1).max(80),
  type: z.enum(PAGE_TYPES),
  status: z.enum(["draft", "live"]).default("live"),
  showInNav: z.boolean().default(false),
  seo: z.object({ title: z.string().max(70).default(""), description: z.string().max(170).default("") }).default({ title: "", description: "" }),
  sections: z.array(sectionInstanceSchema).max(SITE_LIMITS.sectionsPerPage),
});
export type SitePage = z.infer<typeof pageSchema>;

const navItemSchema = linkSchema.extend({
  id: z.string().max(40),
  children: z.array(linkSchema.extend({ id: z.string().max(40) })).max(SITE_LIMITS.navChildren).default([]),
});
export type NavItem = z.infer<typeof navItemSchema>;

export const navigationSchema = z.object({
  header: z.array(navItemSchema).max(SITE_LIMITS.navItems).default([]),
  footer: z
    .array(z.object({ id: z.string().max(40), title: z.string().max(40), links: z.array(linkSchema.extend({ id: z.string().max(40) })).max(10) }))
    .max(SITE_LIMITS.footerGroups)
    .default([]),
});
export type Navigation = z.infer<typeof navigationSchema>;

export interface SiteContent {
  themeId: string;
  themeSettings: Record<string, unknown>;
  globals: { header: Record<string, unknown>; footer: Record<string, unknown> };
  navigation: Navigation;
  pages: SitePage[];
}

export type SiteIssue = { path: string; message: string };

/** Validates and normalises one section (migrating older schema versions). */
export function normalizeSection(raw: SectionInstance): { section: SectionInstance; issues: SiteIssue[] } {
  const def = getSection(raw.type);
  if (!def) return { section: raw, issues: [{ path: raw.id, message: `Unknown section type "${raw.type}"` }] };
  if (def.global) return { section: raw, issues: [{ path: raw.id, message: `${def.name} cannot be added to a page` }] };
  let settings = raw.settings as Record<string, unknown>;
  if (raw.v < def.schemaVersion && def.migrate) settings = def.migrate(settings, raw.v);
  if (raw.v > def.schemaVersion) return { section: raw, issues: [{ path: raw.id, message: `${def.name} uses a newer schema version` }] };
  const parsed = def.schema.safeParse(settings);
  if (!parsed.success) {
    return {
      section: raw,
      issues: parsed.error.issues.map((i) => ({ path: `${raw.id}.${i.path.join(".")}`, message: `${def.name}: ${i.message}` })),
    };
  }
  return { section: { ...raw, v: def.schemaVersion, settings: parsed.data as Record<string, unknown> }, issues: [] };
}

export function normalizeGlobal(type: "header" | "footer", raw: unknown): Record<string, unknown> {
  const def = getSection(type)!;
  const parsed = def.schema.safeParse(raw ?? {});
  return (parsed.success ? parsed.data : def.schema.parse({})) as Record<string, unknown>;
}

export function validatePageSlug(slug: string, type: PageType): string | null {
  if (type === "home") return slug === "" ? null : "Home page slug must be empty";
  if (!RESOURCE_SLUG_RE.test(slug) || slug.length > 60) return "Use lowercase letters, numbers and hyphens";
  if (RESERVED_PAGE_SLUGS.has(slug)) return "This URL is reserved by the storefront";
  return null;
}

/**
 * Full-site validation used before every draft save and before publishing.
 * Returns a normalised copy (defaults applied, migrations run) plus any issues.
 */
export function validateSite(input: SiteContent): { site: SiteContent; issues: SiteIssue[] } {
  const issues: SiteIssue[] = [];
  const nav = navigationSchema.safeParse(input.navigation ?? {});
  if (!nav.success) issues.push(...nav.error.issues.map((i) => ({ path: `navigation.${i.path.join(".")}`, message: i.message })));
  if (input.pages.length > SITE_LIMITS.pages) issues.push({ path: "pages", message: `A site can have at most ${SITE_LIMITS.pages} pages` });

  const slugs = new Set<string>();
  const ids = new Set<string>();
  let homeCount = 0;
  const pages: SitePage[] = [];
  for (const rawPage of input.pages) {
    const p = pageSchema.safeParse(rawPage);
    if (!p.success) {
      issues.push(...p.error.issues.map((i) => ({ path: `page.${i.path.join(".")}`, message: i.message })));
      continue;
    }
    const page = p.data;
    if (page.type === "home") homeCount++;
    const slugErr = validatePageSlug(page.slug, page.type);
    if (slugErr) issues.push({ path: `page.${page.id}.slug`, message: `${page.title}: ${slugErr}` });
    if (slugs.has(page.slug)) issues.push({ path: `page.${page.id}.slug`, message: `Duplicate page URL "/${page.slug}"` });
    slugs.add(page.slug);
    const sections: SectionInstance[] = [];
    const counts = new Map<string, number>();
    for (const s of page.sections) {
      if (ids.has(s.id)) issues.push({ path: s.id, message: "Duplicate section id" });
      ids.add(s.id);
      const { section, issues: si } = normalizeSection(s);
      issues.push(...si.map((x) => ({ ...x, path: `page.${page.id}.${x.path}` })));
      const def = getSection(s.type);
      const n = (counts.get(s.type) ?? 0) + 1;
      counts.set(s.type, n);
      if (def?.maxPerPage && n > def.maxPerPage) issues.push({ path: `page.${page.id}.${s.id}`, message: `Only ${def.maxPerPage} ${def.name} section(s) allowed per page` });
      sections.push(section);
    }
    pages.push({ ...page, sections });
  }
  if (homeCount !== 1) issues.push({ path: "pages", message: "The site must have exactly one home page" });

  return {
    site: {
      themeId: input.themeId,
      themeSettings: input.themeSettings ?? {},
      globals: { header: normalizeGlobal("header", input.globals?.header), footer: normalizeGlobal("footer", input.globals?.footer) },
      navigation: nav.success ? nav.data : { header: [], footer: [] },
      pages,
    },
    issues,
  };
}

let counter = 0;
export function newId(prefix = "s"): string {
  counter = (counter + 1) % 1_000_000;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${rand}${counter.toString(36)}`.slice(0, 40);
}

export function makeSection(type: string, overrides: Record<string, unknown> = {}): SectionInstance {
  const def = getSection(type);
  if (!def) throw new Error(`Unknown section ${type}`);
  const settings = structuredClone({ ...(def.defaults as Record<string, unknown>), ...overrides });
  return { id: newId(), type, v: def.schemaVersion, enabled: true, settings };
}
