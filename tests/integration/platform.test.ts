import { describe, expect, it, beforeAll } from "vitest";
import { Types } from "mongoose";
import { Store, PublishedVersion, Subscription, StoreUsage, Product } from "@/models";
import { createMerchant, createProduct, publishStore, setPlanLimits } from "./helpers";
import { getDraft, saveDraft, publishSite, rollbackTo, createCheckpoint, listHistory, restoreIntoDraft, changeTheme } from "@/server/services/site.service";
import { loadPublicStore, loadPublishedContent, loadDraftContent } from "@/server/services/storefront.service";
import { saveProduct } from "@/server/services/product.service";
import { recordPaymentAndActivate, extendTrial, runSubscriptionSweep, requestPlanChange } from "@/server/services/subscription.service";
import { getEntitlements } from "@/server/services/entitlement.service";
import { addDomain } from "@/server/services/domain.service";
import { inviteStaff, acceptInvitation, changeMemberRole } from "@/server/services/staff.service";
import { savePlan, platformOverview } from "@/server/services/platform.service";
import { invalidateTenant } from "@/lib/cache";
import { makeSection } from "@/features/builder/site-schema";
import { MerchantInvitation, User } from "@/models";
import { hashPassword, sha256 } from "@/lib/auth/password";

const admin = { kind: "platform" as const, userId: new Types.ObjectId().toString() };

describe("draft / publish / rollback", () => {
  let m: Awaited<ReturnType<typeof createMerchant>>;
  beforeAll(async () => {
    m = await createMerchant("Publisher");
  });

  it("new stores start as DRAFT with no published version", async () => {
    const s = await loadPublicStore(m.storeId);
    expect(s!.status).toBe("DRAFT");
    expect(s!.open).toBe(false);
    expect(await loadPublishedContent(s!)).toBeNull();
  });

  it("publishing creates an immutable version; draft edits don't touch live", async () => {
    await publishStore(m.ctx);
    await invalidateTenant(m.storeId);
    const store = (await loadPublicStore(m.storeId))!;
    expect(store.status).toBe("PUBLISHED");
    const live1 = (await loadPublishedContent(store))!;
    const heading1 = JSON.stringify(live1.pages[0].sections);

    const d = await getDraft(m.ctx);
    d.pages[0].sections.unshift(makeSection("rich-text", { heading: "DRAFT ONLY CHANGE" }));
    await saveDraft(m.ctx, { revision: d.revision, site: d });
    await invalidateTenant(m.storeId);
    const live1b = (await loadPublishedContent((await loadPublicStore(m.storeId))!))!;
    expect(JSON.stringify(live1b.pages[0].sections)).toBe(heading1);
    expect(JSON.stringify((await loadDraftContent(m.storeId))!.pages[0].sections)).toContain("DRAFT ONLY CHANGE");

    await publishSite(m.ctx, "v2");
    await invalidateTenant(m.storeId);
    const live2 = (await loadPublishedContent((await loadPublicStore(m.storeId))!))!;
    expect(JSON.stringify(live2.pages[0].sections)).toContain("DRAFT ONLY CHANGE");

    const r = await rollbackTo(m.ctx, 1);
    await invalidateTenant(m.storeId);
    const live3 = (await loadPublishedContent((await loadPublicStore(m.storeId))!))!;
    expect(JSON.stringify(live3.pages[0].sections)).toBe(heading1);
    expect(r.version).toBe(3);
    // Draft is untouched by a live rollback.
    expect(JSON.stringify((await loadDraftContent(m.storeId))!.pages)).toContain("DRAFT ONLY CHANGE");
    // Versions are immutable.
    await expect(PublishedVersion.updateOne({ storeId: m.ctx.storeOid, version: 1 }, { $set: { note: "x" } })).rejects.toThrow(/immutable/);
  });

  it("rejects stale draft saves (optimistic concurrency)", async () => {
    const d = await getDraft(m.ctx);
    await saveDraft(m.ctx, { revision: d.revision, site: d });
    await expect(saveDraft(m.ctx, { revision: d.revision, site: d })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("only publishes live pages; draft policy pages stay private", async () => {
    const d = await getDraft(m.ctx);
    const faq = d.pages.find((p) => p.slug === "faq")!;
    expect(faq.status).toBe("draft");
    await publishSite(m.ctx);
    await invalidateTenant(m.storeId);
    const live = (await loadPublishedContent((await loadPublicStore(m.storeId))!))!;
    expect(live.pages.some((p) => p.slug === "faq")).toBe(false);
  });

  it("checkpoints restore into the draft", async () => {
    await createCheckpoint(m.ctx, "Before experiment");
    const d = await getDraft(m.ctx);
    d.pages[0].title = "Experiment";
    await saveDraft(m.ctx, { revision: d.revision, site: d });
    const h = await listHistory(m.ctx);
    await restoreIntoDraft(m.ctx, { kind: "checkpoint", id: h.checkpoints.find((c) => c.label === "Before experiment")!.id });
    expect((await getDraft(m.ctx)).pages[0].title).toBe("Home");
  });

  it("theme switches never delete business data and premium themes are gated", async () => {
    await createProduct(m.ctx, { name: "Keep me" });
    const before = await Product.countDocuments({ storeId: m.ctx.storeOid });
    await changeTheme(m.ctx, "market", { applyTemplate: true });
    expect((await getDraft(m.ctx)).themeId).toBe("market");
    expect(await Product.countDocuments({ storeId: m.ctx.storeOid })).toBe(before);
    await Subscription.updateOne({ storeId: m.ctx.storeOid }, { $set: { "plan.features.premiumThemes": false } });
    await expect(changeTheme(m.ctx, "atelier", { applyTemplate: false })).rejects.toMatchObject({ code: "LIMIT_EXCEEDED" });
  });
});

describe("subscriptions & entitlements", () => {
  it("new stores get a trial with plan features", async () => {
    const m = await createMerchant("Trial");
    const e = await getEntitlements(m.storeId);
    expect(e.status).toBe("TRIALING");
    expect(e.canOperate).toBe(true);
  });

  it("enforces product quota atomically, even under concurrency", async () => {
    const m = await createMerchant("Quota");
    await setPlanLimits(m.storeId, { products: 3 });
    const results = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => saveProduct(m.ctx, null, { name: `Q${i}`, variants: [{ optionValues: [], price: 100 }] })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(results.filter((r) => r.status === "rejected").every((r) => (r as PromiseRejectedResult).reason.code === "LIMIT_EXCEEDED")).toBe(true);
    expect((await StoreUsage.findOne({ storeId: m.ctx.storeOid }).lean())!.products).toBe(3);
    expect(await Product.countDocuments({ storeId: m.ctx.storeOid })).toBe(3);
  });

  it("expired subscriptions block changes and storefront orders, without deleting data", async () => {
    const m = await createMerchant("Expire");
    await publishStore(m.ctx);
    await createProduct(m.ctx);
    const productCount = await Product.countDocuments({ storeId: m.ctx.storeOid });
    await Subscription.updateOne({ storeId: m.ctx.storeOid }, { $set: { trialEndsAt: new Date(Date.now() - 1000) } });
    const sweep = await runSubscriptionSweep();
    expect(sweep.changed).toBeGreaterThanOrEqual(1);
    await invalidateTenant(m.storeId);
    expect((await getEntitlements(m.storeId)).status).toBe("EXPIRED");
    await expect(saveProduct(m.ctx, null, { name: "Blocked", variants: [{ optionValues: [], price: 100 }] })).rejects.toMatchObject({ code: "LIMIT_EXCEEDED" });
    expect((await loadPublicStore(m.storeId))!.open).toBe(false);
    expect(await Product.countDocuments({ storeId: m.ctx.storeOid })).toBe(productCount); // nothing deleted

    await recordPaymentAndActivate(admin, m.storeId, { planCode: "starter", months: 1, amount: 49900, method: "OFFLINE_UPI", reference: "UPI-REF-001" });
    await invalidateTenant(m.storeId);
    const e = await getEntitlements(m.storeId);
    expect(e.status).toBe("ACTIVE");
    expect(e.planCode).toBe("starter");
    expect(e.features.customDomain).toBe(false);
    await expect(addDomain(m.ctx, "shop.expire-example.com")).rejects.toMatchObject({ code: "LIMIT_EXCEEDED" });
    await expect(recordPaymentAndActivate(admin, m.storeId, { planCode: "starter", months: 1, amount: 49900, method: "OFFLINE_UPI", reference: "UPI-REF-001" })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("trial extension and downgrade safety", async () => {
    const m = await createMerchant("Downgrade");
    await extendTrial(admin, m.storeId, 10, "Onboarding assistance");
    await setPlanLimits(m.storeId, { products: 1000 });
    await savePlan(admin, null, { code: "tiny", name: "Tiny", priceMonthly: 100, features: { customDomain: false, premiumThemes: false, advancedAnalytics: false, advancedBuilder: false, staffAccounts: false, csvImport: false }, limits: { products: 1, staff: 0, storageMb: 10, pages: 5 } });
    await createProduct(m.ctx);
    await createProduct(m.ctx);
    await expect(requestPlanChange(m.ctx, "tiny", "")).rejects.toMatchObject({ code: "LIMIT_EXCEEDED" });
  });

  it("platform overview separates SaaS revenue from merchant GMV", async () => {
    const o = await platformOverview(admin);
    expect(o.revenue.collectionsAll).toBe(49900);
    expect(o.gmv).toHaveProperty("all");
    expect(o.stores.total).toBeGreaterThan(0);
  });
});

describe("staff invitations", () => {
  it("requires the invited email and blocks privilege escalation", async () => {
    const m = await createMerchant("Team");
    await inviteStaff(m.ctx, { email: "staffer@test.dev", role: "ORDER_MANAGER" });
    const inv = await MerchantInvitation.findOne({ storeId: m.ctx.storeOid }).lean();
    expect(inv).toBeTruthy();
    // Token is stored hashed; we can't recover it, so simulate the email link with a known token.
    const token = "known-invite-token-for-test-0000000000";
    await MerchantInvitation.updateOne({ _id: inv!._id, storeId: m.ctx.storeOid }, { $set: { tokenHash: sha256(token) } });
    const wrong = await User.create({ name: "Wrong", email: "wrong@test.dev", passwordHash: await hashPassword("password123") });
    await expect(acceptInvitation(String(wrong._id), token)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const right = await User.create({ name: "Staffer", email: "staffer@test.dev", passwordHash: await hashPassword("password123") });
    await acceptInvitation(String(right._id), token);
    await expect(inviteStaff(m.ctx, { email: "x@test.dev", role: "STORE_OWNER" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(changeMemberRole(m.ctx, m.userId, "ANALYST")).rejects.toMatchObject({ code: "FORBIDDEN" });
    const s = await Store.findById(m.ctx.storeOid).lean();
    expect(s).toBeTruthy();
  });
});

describe("first publish readiness", () => {
  it("refuses a first publish until the launch checklist's required items are done", async () => {
    const m = await createMerchant("NotReady");
    await expect(publishSite(m.ctx)).rejects.toMatchObject({ code: "BAD_REQUEST", message: expect.stringContaining("Finish these before publishing") });
    expect((await Store.findById(m.ctx.storeOid).lean())!.status).toBe("DRAFT");
    await publishStore(m.ctx);
    expect((await Store.findById(m.ctx.storeOid).lean())!.status).toBe("PUBLISHED");
  });
});
