import "server-only";
import { sanitizeRichText } from "@/lib/security/sanitize";
import { createHmac, timingSafeEqual } from "node:crypto";
import { Types } from "mongoose";
import { withTransaction } from "@/lib/db/connect";
import { AppError } from "@/lib/errors";
import { env } from "@/lib/env";
import { invalidateTenant } from "@/lib/cache";
import { SiteDraft, SiteRevision, PublishedVersion, Store, ThemeDefinition } from "@/models";
import { validateSite, type SiteContent, type SitePage, newId, makeSection, validatePageSlug, type Navigation, navigationSchema } from "@/features/builder/site-schema";
import { isAllowedImageUrl } from "@/features/builder/fields";
import { THEMES, getTheme, isThemeId } from "@/features/themes/registry";
import { validateThemeOverrides } from "@/features/themes/settings";
import { canStoreTransition } from "@/features/stores/lifecycle";
import { assertPermission, type MerchantCtx } from "@/server/context";
import { audit } from "@/server/audit";
import { assertCanOperate, getEntitlements } from "./entitlement.service";
import { notifyMerchantInbox } from "./notification.service";
import { slugify } from "@/lib/security/slug";
import { z } from "zod";

export type DraftDto = SiteContent & { revision: number; lastPublishedRevision: number; updatedAt: string };

function toContent(d: { themeId: string; themeSettings?: unknown; globals?: unknown; navigation?: unknown; pages?: unknown }): SiteContent {
  return {
    themeId: d.themeId,
    themeSettings: (d.themeSettings ?? {}) as Record<string, unknown>,
    globals: (d.globals ?? { header: {}, footer: {} }) as SiteContent["globals"],
    navigation: (d.navigation ?? { header: [], footer: [] }) as Navigation,
    pages: (d.pages ?? []) as SitePage[],
  };
}

export async function getDraft(ctx: MerchantCtx): Promise<DraftDto> {
  assertPermission(ctx, "store.view");
  const d = await SiteDraft.findOne({ storeId: ctx.storeOid }).lean();
  if (!d) throw new AppError("NOT_FOUND", "Website not found");
  return { ...toContent(d), revision: d.revision, lastPublishedRevision: d.lastPublishedRevision ?? 0, updatedAt: (d.updatedAt ?? new Date()).toISOString() };
}

/** Every image referenced by site content must be this store's media (or an approved demo host). */
function assertImagesOwned(storeId: string, site: SiteContent) {
  const json = JSON.stringify(site);
  const urls = json.match(/"url":"([^"]+)"/g) ?? [];
  for (const m of urls) {
    const url = m.slice(7, -1);
    if (!url) continue;
    if (!isAllowedImageUrl(url)) throw new AppError("VALIDATION", "An image URL is not allowed. Choose images from your media library.");
    if (url.startsWith("/api/media/file/") && !url.startsWith(`/api/media/file/${storeId}/`)) throw new AppError("FORBIDDEN", "An image does not belong to this store");
    if (url.includes("res.cloudinary.com") && !url.includes(`/commerceos/${storeId}/`)) throw new AppError("FORBIDDEN", "An image does not belong to this store");
  }
}

export async function themeAvailability(storeId: string) {
  const [defs, ent] = await Promise.all([ThemeDefinition.find({}).lean(), getEntitlements(storeId)]);
  const byId = new Map(defs.map((d) => [d.themeId, d]));
  return THEMES.map((t) => {
    const d = byId.get(t.id);
    const premium = d?.premium ?? t.premium;
    const enabled = d?.enabled ?? true;
    return { id: t.id, name: t.name, tagline: t.tagline, description: t.description, bestFor: t.bestFor, swatch: t.swatch, premium, enabled, deprecated: d?.deprecated ?? false, locked: premium && !ent.features.premiumThemes };
  });
}

async function assertThemeAllowed(storeId: string, themeId: string) {
  if (!isThemeId(themeId)) throw new AppError("VALIDATION", "Unknown theme");
  const t = (await themeAvailability(storeId)).find((x) => x.id === themeId)!;
  if (!t.enabled) throw new AppError("FORBIDDEN", "This theme is currently unavailable");
  if (t.locked) throw new AppError("LIMIT_EXCEEDED", `${t.name} is a premium theme. Upgrade your plan to use it.`);
}

function checkContent(ctx: MerchantCtx, site: SiteContent, pagesLimit: number) {
  const { site: normalized, issues } = validateSite(site);
  if (issues.length) throw new AppError("VALIDATION", issues[0].message, Object.fromEntries(issues.slice(0, 20).map((i) => [i.path, i.message])));
  // Validate the merged result, so partial overrides cannot smuggle invalid values.
  const ts = validateThemeOverrides(getTheme(normalized.themeId).defaults, normalized.themeSettings);
  if (!ts.ok) throw new AppError("VALIDATION", ts.message);
  if (pagesLimit >= 0 && normalized.pages.length > pagesLimit + 5) throw new AppError("LIMIT_EXCEEDED", `Your plan allows ${pagesLimit} custom pages`);
  assertImagesOwned(ctx.storeId, normalized);
  // Rich text is stored sanitised, so every consumer (renderer, preview, exports) gets safe HTML.
  for (const page of normalized.pages) {
    for (const s of page.sections) {
      const st = s.settings as { html?: unknown };
      if (s.type === "rich-text" && typeof st.html === "string") st.html = sanitizeRichText(st.html);
    }
  }
  return normalized;
}

const saveInputSchema = z.object({ revision: z.number().int().min(0), site: z.unknown() });

/** Saves the draft. `revision` must match the stored revision (optimistic concurrency). */
export async function saveDraft(ctx: MerchantCtx, raw: unknown) {
  assertPermission(ctx, "builder.edit");
  const ent = await assertCanOperate(ctx.storeId);
  const { revision, site } = saveInputSchema.parse(raw);
  const content = site as SiteContent;
  if (!content || typeof content !== "object" || !Array.isArray(content.pages)) throw new AppError("VALIDATION", "Invalid website data");
  const current = await SiteDraft.findOne({ storeId: ctx.storeOid }).select("themeId").lean();
  if (!current) throw new AppError("NOT_FOUND", "Website not found");
  if (content.themeId !== current.themeId) await assertThemeAllowed(ctx.storeId, content.themeId);
  const normalized = checkContent(ctx, content, ent.limits.pages);
  const res = await SiteDraft.updateOne(
    { storeId: ctx.storeOid, revision },
    { $set: { themeId: normalized.themeId, themeSettings: normalized.themeSettings, globals: normalized.globals, navigation: normalized.navigation, pages: normalized.pages, updatedBy: ctx.userId }, $inc: { revision: 1 } },
  );
  if (res.modifiedCount !== 1) throw new AppError("CONFLICT", "This website was changed in another tab or by a teammate. Reload to get the latest version.");
  return { revision: revision + 1 };
}

/** Applies a mutation to the draft with revision-checked retries (used by page/nav managers). */
async function mutateDraft(ctx: MerchantCtx, fn: (site: SiteContent) => void | Promise<void>) {
  assertPermission(ctx, "builder.edit");
  const ent = await assertCanOperate(ctx.storeId);
  for (let attempt = 0; attempt < 3; attempt++) {
    const d = await SiteDraft.findOne({ storeId: ctx.storeOid }).lean();
    if (!d) throw new AppError("NOT_FOUND", "Website not found");
    const site = structuredClone(toContent(d));
    await fn(site);
    const normalized = checkContent(ctx, site, ent.limits.pages);
    const res = await SiteDraft.updateOne(
      { storeId: ctx.storeOid, revision: d.revision },
      { $set: { ...normalized, updatedBy: ctx.userId }, $inc: { revision: 1 } },
    );
    if (res.modifiedCount === 1) return normalized;
  }
  throw new AppError("CONFLICT", "The website is being edited elsewhere. Please try again.");
}

/* ───────────── Version history (draft checkpoints) ───────────── */

export async function createCheckpoint(ctx: MerchantCtx, label: string) {
  assertPermission(ctx, "builder.edit");
  const d = await SiteDraft.findOne({ storeId: ctx.storeOid }).lean();
  if (!d) throw new AppError("NOT_FOUND", "Website not found");
  await SiteRevision.create({ storeId: ctx.storeOid, label: label.slice(0, 120) || "Saved draft", draftRevision: d.revision, snapshot: toContent(d), createdBy: ctx.userId });
  // Retain the most recent 30 checkpoints.
  const old = await SiteRevision.find({ storeId: ctx.storeOid }).sort({ createdAt: -1 }).skip(30).select("_id").lean();
  if (old.length) await SiteRevision.deleteMany({ storeId: ctx.storeOid, _id: { $in: old.map((o) => o._id) } });
}

export async function listHistory(ctx: MerchantCtx) {
  assertPermission(ctx, "store.view");
  const [checkpoints, versions, store] = await Promise.all([
    SiteRevision.find({ storeId: ctx.storeOid }).sort({ createdAt: -1 }).limit(30).select("label draftRevision createdAt").lean(),
    PublishedVersion.find({ storeId: ctx.storeOid }).sort({ version: -1 }).limit(30).select("version note createdAt restoredFromVersion").lean(),
    Store.findById(ctx.storeOid).select("activeVersionNumber").lean(),
  ]);
  return {
    checkpoints: checkpoints.map((c) => ({ id: String(c._id), label: c.label, createdAt: c.createdAt!.toISOString() })),
    versions: versions.map((v) => ({ id: String(v._id), version: v.version, note: v.note, createdAt: v.createdAt!.toISOString(), restoredFrom: v.restoredFromVersion, live: v.version === store?.activeVersionNumber })),
  };
}

/** Restores a checkpoint OR a published version into the editable draft (live site unaffected). */
export async function restoreIntoDraft(ctx: MerchantCtx, source: { kind: "checkpoint" | "version"; id: string }) {
  assertPermission(ctx, "builder.edit");
  if (!/^[a-f0-9]{24}$/.test(source.id)) throw new AppError("NOT_FOUND", "Version not found");
  const id = new Types.ObjectId(source.id);
  const snap =
    source.kind === "checkpoint"
      ? (await SiteRevision.findOne({ _id: id, storeId: ctx.storeOid }).lean())?.snapshot
      : (await PublishedVersion.findOne({ _id: id, storeId: ctx.storeOid }).lean())?.snapshot;
  if (!snap) throw new AppError("NOT_FOUND", "Version not found");
  await createCheckpoint(ctx, "Before restore");
  await mutateDraft(ctx, (site) => {
    Object.assign(site, toContent(snap as SiteContent));
  });
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "site.draft_restored", metadata: source });
}

/* ───────────── Publishing ───────────── */

/**
 * Publish: validate the complete draft, write an immutable PublishedVersion, then atomically
 * move Store.activeVersionId to it (and set status PUBLISHED). Caches for this tenant are
 * invalidated; the change is audited.
 */
export async function publishSite(ctx: MerchantCtx, note = "") {
  assertPermission(ctx, "store.publish");
  const ent = await assertCanOperate(ctx.storeId);
  const draft = await SiteDraft.findOne({ storeId: ctx.storeOid }).lean();
  if (!draft) throw new AppError("NOT_FOUND", "Website not found");
  await assertThemeAllowed(ctx.storeId, draft.themeId);
  const content = checkContent(ctx, toContent(draft), ent.limits.pages);
  const snapshot = { ...content, pages: content.pages.filter((p) => p.status === "live") };
  // First publish requires the launch checklist's required items (enforced here, not only in the UI).
  const current = await Store.findById(ctx.storeOid).select("activeVersionId").lean();
  if (current && !current.activeVersionId) {
    const { launchChecklist } = await import("./readiness.service");
    const list = await launchChecklist(ctx);
    if (!list.readyToPublish) {
      const missing = list.items.filter((i) => i.required && !i.done).map((i) => i.label);
      throw new AppError("BAD_REQUEST", `Finish these before publishing: ${missing.join("; ")}`);
    }
  }

  const result = await withTransaction(async (session) => {
    const store = await Store.findById(ctx.storeOid).session(session).lean();
    if (!store) throw new AppError("NOT_FOUND", "Store not found");
    if (store.status === "SUSPENDED") throw new AppError("FORBIDDEN", "This store is suspended and cannot be published");
    if (store.status !== "PUBLISHED" && !canStoreTransition(store.status, "PUBLISHED")) throw new AppError("BAD_REQUEST", "This store cannot be published from its current state");
    const last = await PublishedVersion.findOne({ storeId: ctx.storeOid }).sort({ version: -1 }).select("version").session(session).lean();
    const version = (last?.version ?? 0) + 1;
    const [pv] = await PublishedVersion.create([{ storeId: ctx.storeOid, version, snapshot, publishedBy: ctx.userId, note: note.slice(0, 200), sourceDraftRevision: draft.revision }], { session });
    const upd = await Store.updateOne(
      { _id: ctx.storeOid, status: store.status, activeVersionNumber: store.activeVersionNumber },
      { $set: { activeVersionId: pv._id, activeVersionNumber: version, status: "PUBLISHED", publishedAt: store.publishedAt ?? new Date(), themeId: content.themeId } },
      { session },
    );
    if (upd.modifiedCount !== 1) throw new AppError("CONFLICT", "Another publish happened at the same time. Please try again.");
    await SiteDraft.updateOne({ storeId: ctx.storeOid }, { $set: { lastPublishedRevision: draft.revision } }, { session });
    await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "site.published", targetType: "PublishedVersion", targetId: String(pv._id), metadata: { version, firstPublish: store.status !== "PUBLISHED" } }, session);
    return { version, firstPublish: !store.publishedAt };
  });
  await invalidateTenant(ctx.storeId);
  if (result.firstPublish) await notifyMerchantInbox(ctx.storeId, "store_published", "Your store is live!", "Customers can now visit your storefront.", "/");
  return result;
}

/** Rollback = publish a new immutable version whose content equals an older version. */
export async function rollbackTo(ctx: MerchantCtx, version: number) {
  assertPermission(ctx, "store.publish");
  await assertCanOperate(ctx.storeId);
  const result = await withTransaction(async (session) => {
    const target = await PublishedVersion.findOne({ storeId: ctx.storeOid, version }).session(session).lean();
    if (!target) throw new AppError("NOT_FOUND", "Version not found");
    const store = await Store.findById(ctx.storeOid).session(session).lean();
    if (!store || store.status === "SUSPENDED") throw new AppError("FORBIDDEN", "This store cannot be changed right now");
    const last = await PublishedVersion.findOne({ storeId: ctx.storeOid }).sort({ version: -1 }).select("version").session(session).lean();
    const next = (last?.version ?? 0) + 1;
    const [pv] = await PublishedVersion.create([{ storeId: ctx.storeOid, version: next, snapshot: target.snapshot, publishedBy: ctx.userId, note: `Rolled back to version ${version}`, restoredFromVersion: version }], { session });
    await Store.updateOne({ _id: ctx.storeOid }, { $set: { activeVersionId: pv._id, activeVersionNumber: next, themeId: (target.snapshot as SiteContent).themeId } }, { session });
    await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "site.rolled_back", metadata: { to: version, newVersion: next } }, session);
    return { version: next };
  });
  await invalidateTenant(ctx.storeId);
  return result;
}

/* ───────────── Themes ───────────── */

export async function changeTheme(ctx: MerchantCtx, themeId: string, opts: { applyTemplate: boolean }) {
  await assertThemeAllowed(ctx.storeId, themeId);
  await createCheckpoint(ctx, `Before switching to ${getTheme(themeId).name}`);
  await mutateDraft(ctx, (site) => {
    const prev = site.themeSettings as { colors?: { primary?: string; secondary?: string } };
    site.themeId = themeId;
    // Theme defaults take over; brand colors carry across. No business data is touched.
    site.themeSettings = prev?.colors?.primary ? { colors: { ...getTheme(themeId).defaults.colors, primary: prev.colors.primary, secondary: prev.colors.secondary ?? getTheme(themeId).defaults.colors.secondary } } : {};
    site.globals = { header: { ...(getTheme(themeId).headerDefaults ?? {}) }, footer: { ...site.globals.footer, ...(getTheme(themeId).footerDefaults ?? {}) } };
    if (opts.applyTemplate) {
      const home = site.pages.find((p) => p.type === "home");
      if (home) home.sections = getTheme(themeId).homeTemplate();
    }
  });
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "site.theme_changed", metadata: { themeId } });
}

/* ───────────── Pages & navigation ───────────── */

const pageMetaSchema = z.object({
  title: z.string().trim().min(1).max(80),
  slug: z.string().trim().toLowerCase().max(60),
  status: z.enum(["draft", "live"]),
  showInNav: z.boolean(),
  seo: z.object({ title: z.string().max(70), description: z.string().max(170) }),
});

export async function createPage(ctx: MerchantCtx, raw: unknown) {
  const input = z.object({ title: z.string().trim().min(1).max(80), template: z.enum(["blank", "about", "faq", "contact", "policy"]).default("blank") }).parse(raw);
  let createdId = "";
  await mutateDraft(ctx, (site) => {
    const base = slugify(input.title) || "page";
    let slug = base;
    for (let i = 2; site.pages.some((p) => p.slug === slug) || validatePageSlug(slug, "custom"); i++) slug = `${base}-${i}`;
    const sections =
      input.template === "faq" ? [makeSection("faq", { items: [] })]
        : input.template === "contact" ? [makeSection("contact-form", {})]
          : [makeSection("rich-text", { heading: input.title, html: "" })];
    const type = input.template === "blank" ? "custom" : input.template === "policy" ? "policy" : input.template;
    const page: SitePage = { id: newId("p"), slug, title: input.title, type, status: "draft", showInNav: false, seo: { title: "", description: "" }, sections };
    createdId = page.id;
    site.pages.push(page);
  });
  return { id: createdId };
}

export async function updatePageMeta(ctx: MerchantCtx, pageId: string, raw: unknown) {
  const input = pageMetaSchema.parse(raw);
  await mutateDraft(ctx, (site) => {
    const page = site.pages.find((p) => p.id === pageId);
    if (!page) throw new AppError("NOT_FOUND", "Page not found");
    if (page.type !== "home") {
      const err = validatePageSlug(input.slug, page.type);
      if (err) throw new AppError("VALIDATION", err, { slug: err });
      if (site.pages.some((p) => p.id !== pageId && p.slug === input.slug)) throw new AppError("CONFLICT", "Another page already uses this URL", { slug: "Already in use" });
      page.slug = input.slug;
      page.status = input.status;
    }
    page.title = input.title;
    page.showInNav = input.showInNav;
    page.seo = input.seo;
  });
}

export async function duplicatePage(ctx: MerchantCtx, pageId: string) {
  await mutateDraft(ctx, (site) => {
    const page = site.pages.find((p) => p.id === pageId);
    if (!page) throw new AppError("NOT_FOUND", "Page not found");
    let slug = `${page.slug || "home"}-copy`;
    for (let i = 2; site.pages.some((p) => p.slug === slug); i++) slug = `${page.slug || "home"}-copy-${i}`;
    site.pages.push({ ...structuredClone(page), id: newId("p"), slug, title: `${page.title} (copy)`, type: page.type === "home" ? "custom" : page.type, status: "draft", sections: page.sections.map((s) => ({ ...structuredClone(s), id: newId() })) });
  });
}

export async function deletePage(ctx: MerchantCtx, pageId: string) {
  assertPermission(ctx, "builder.edit");
  const d = await SiteDraft.findOne({ storeId: ctx.storeOid }).select("pages.id pages.title").lean();
  const title = (d?.pages as { id: string; title: string }[] | undefined)?.find((p) => p.id === pageId)?.title;
  if (title) await createCheckpoint(ctx, `Before deleting page “${title}”`.slice(0, 80));
  await mutateDraft(ctx, (site) => {
    const page = site.pages.find((p) => p.id === pageId);
    if (!page) throw new AppError("NOT_FOUND", "Page not found");
    if (page.type === "home") throw new AppError("BAD_REQUEST", "The home page cannot be deleted");
    site.pages = site.pages.filter((p) => p.id !== pageId);
    // Remove menu links pointing at the deleted page.
    const href = `/pages/${page.slug}`;
    site.navigation.header = site.navigation.header.filter((n) => n.href !== href).map((n) => ({ ...n, children: n.children.filter((c) => c.href !== href) }));
    site.navigation.footer = site.navigation.footer.map((g) => ({ ...g, links: g.links.filter((l) => l.href !== href) }));
  });
}

export async function saveNavigation(ctx: MerchantCtx, raw: unknown) {
  const nav = navigationSchema.parse(raw);
  await mutateDraft(ctx, (site) => {
    site.navigation = nav;
  });
}

/* ───────────── Preview links (signed, expiring) ───────────── */

function sign(payload: string) {
  return createHmac("sha256", env.SESSION_SECRET).update(`preview:${payload}`).digest("base64url");
}

export async function createPreviewToken(ctx: MerchantCtx, hours = 24) {
  assertPermission(ctx, "builder.edit");
  const exp = Math.floor(Date.now() / 1000) + hours * 3600;
  const payload = `${ctx.storeId}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

/** Returns the store id if the token is valid for that store and unexpired. */
export function verifyPreviewToken(token: string | null | undefined, storeId: string): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [sid, exp, sig] = parts;
  if (sid !== storeId || !/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  const expected = Buffer.from(sign(`${sid}.${exp}`));
  const got = Buffer.from(sig);
  return expected.length === got.length && timingSafeEqual(expected, got);
}
