import "server-only";
import { Types } from "mongoose";
import { connectDb, withTransaction } from "@/lib/db/connect";
import { AppError, isMongoDuplicate } from "@/lib/errors";
import { invalidateTenant } from "@/lib/cache";
import { validateStoreSlug } from "@/lib/security/slug";
import {
  Store, StoreMembership, StoreSettings, SiteDraft, Subscription, SubscriptionEvent, StoreUsage, Plan, User, Counter,
} from "@/models";
import { createStoreSchema, storeProfileSchema, brandSchema } from "@/features/stores/schemas";
import { initialSite } from "@/features/themes/registry";
import { FONT_IDS } from "@/features/themes/settings";
import { canStoreTransition } from "@/features/stores/lifecycle";
import { audit } from "@/server/audit";
import { assertPermission, type MerchantCtx } from "@/server/context";
import { ensureDefaultPlans, planSnapshot } from "./entitlement.service";
import { getPlatformSettings } from "./auth.service";
import { enqueueEmail } from "./notification.service";
import { assertMediaBelongs } from "./media.service";
import { env } from "@/lib/env";

export async function isSlugAvailable(slug: string): Promise<{ available: boolean; reason?: string }> {
  const err = validateStoreSlug(slug);
  if (err) return { available: false, reason: err };
  await connectDb();
  const exists = await Store.exists({ slug });
  return exists ? { available: false, reason: "This store URL is already taken" } : { available: true };
}

/**
 * Creates an empty, independent store owned by `userId`: membership (OWNER), settings,
 * initial draft site from the default theme, trial subscription, usage counters. Atomic.
 */
export async function createStore(userId: string, raw: unknown) {
  const input = createStoreSchema.parse(raw);
  await connectDb();
  await ensureDefaultPlans();
  const platform = await getPlatformSettings();
  const trialPlan = (await Plan.findOne({ isDefaultTrialPlan: true, status: "ACTIVE" }).lean()) ?? (await Plan.findOne({ status: "ACTIVE" }).sort({ sortOrder: 1 }).lean());
  if (!trialPlan) throw new AppError("INTERNAL", "No subscription plans are configured");
  const user = await User.findById(userId).lean();
  if (!user) throw new AppError("UNAUTHENTICATED", "Please sign in again");

  try {
    const storeId = await withTransaction(async (session) => {
      const [store] = await Store.create([{ ...input, ownerId: userId, themeId: "minimal", status: "DRAFT" }], { session });
      const sid = store._id as Types.ObjectId;
      await StoreMembership.create([{ storeId: sid, userId, role: "STORE_OWNER", status: "ACTIVE" }], { session });
      await StoreSettings.create(
        [{ storeId: sid, business: { supportEmail: input.email, supportPhone: input.phone, whatsapp: "", legalName: "", gstin: "", invoicePrefix: "INV", address: null } }],
        { session },
      );
      const site = initialSite("minimal", input.name);
      await SiteDraft.create([{ storeId: sid, revision: 1, ...site }], { session });
      const now = new Date();
      const trialEndsAt = new Date(now.getTime() + platform.trialDays * 86400_000);
      await Subscription.create([{ storeId: sid, plan: planSnapshot(trialPlan), status: "TRIALING", trialEndsAt, currentPeriodStart: now, currentPeriodEnd: trialEndsAt }], { session });
      await SubscriptionEvent.create([{ storeId: sid, type: "trial_started", toStatus: "TRIALING", planCode: trialPlan.code, actorId: userId }], { session });
      await StoreUsage.create([{ storeId: sid }], { session });
      await Counter.create([{ storeId: sid, name: "order", seq: 1000 }], { session });
      await User.updateOne({ _id: userId }, { $set: { lastStoreId: sid } }, { session });
      await audit({ storeId: String(sid), actorId: userId, actorType: "MERCHANT", action: "store.created", targetType: "Store", targetId: String(sid) }, session);
      return String(sid);
    });
    await enqueueEmail({
      storeId,
      event: "store.created",
      to: user.email,
      subject: `Your store "${input.name}" is ready to set up`,
      brand: { name: "Start Now" },
      title: "Your store has been created",
      paragraphs: [`${input.name} is in draft mode. Finish setup, add products and publish when you're ready.`, `Your free trial lasts ${platform.trialDays} days.`],
      cta: { label: "Continue setup", url: `${env.APP_URL}/merchant/${storeId}/onboarding` },
    });
    return { storeId };
  } catch (err) {
    if (isMongoDuplicate(err)) throw new AppError("CONFLICT", "This store URL is already taken", { slug: "This store URL is already taken" });
    throw err;
  }
}

export async function listStoresForUser(userId: string) {
  await connectDb();
  const memberships = await StoreMembership.find({ userId: new Types.ObjectId(userId), status: "ACTIVE" }).lean();
  if (!memberships.length) return [];
  const stores = await Store.find({ _id: { $in: memberships.map((m) => m.storeId) }, status: { $ne: "ARCHIVED" } })
    .select("name slug status logo themeId createdAt onboarding")
    .lean();
  const roleOf = new Map(memberships.map((m) => [String(m.storeId), m.role]));
  return stores.map((s) => ({
    id: String(s._id),
    name: s.name,
    slug: s.slug,
    status: s.status,
    logoUrl: s.logo?.url ?? null,
    role: roleOf.get(String(s._id))!,
    onboardingDone: Boolean(s.onboarding?.completedAt),
  }));
}

export async function getStore(ctx: MerchantCtx) {
  const s = await Store.findById(ctx.storeOid).lean();
  if (!s) throw new AppError("NOT_FOUND", "Store not found");
  return s;
}

export async function updateStoreProfile(ctx: MerchantCtx, raw: unknown) {
  assertPermission(ctx, "store.settings");
  const input = storeProfileSchema.parse(raw);
  await Store.updateOne({ _id: ctx.storeOid }, { $set: input });
  await invalidateTenant(ctx.storeId);
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "store.profile_updated" });
}

/** Branding: logo/favicon (must be this store's media) + theme colors & fonts on the draft. */
export async function updateBranding(ctx: MerchantCtx, raw: unknown) {
  assertPermission(ctx, "builder.edit");
  const input = brandSchema.parse(raw);
  if (!FONT_IDS.includes(input.headingFont as (typeof FONT_IDS)[number]) || !FONT_IDS.includes(input.bodyFont as (typeof FONT_IDS)[number])) {
    throw new AppError("VALIDATION", "Choose a supported font");
  }
  for (const m of [input.logo, input.favicon]) if (m?.assetId) await assertMediaBelongs(ctx, m.assetId, m.url);
  await Store.updateOne({ _id: ctx.storeOid }, { $set: { logo: input.logo, favicon: input.favicon, description: input.description } });
  await SiteDraft.updateOne(
    { storeId: ctx.storeOid },
    {
      $set: {
        "themeSettings.colors.primary": input.primary,
        "themeSettings.colors.secondary": input.secondary,
        "themeSettings.typography.headingFont": input.headingFont,
        "themeSettings.typography.bodyFont": input.bodyFont,
      },
      $inc: { revision: 1 },
    },
  );
  await invalidateTenant(ctx.storeId);
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "store.branding_updated" });
}

export const ONBOARDING_STEPS = ["business", "brand", "theme", "commerce", "product", "launch"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export async function completeOnboardingStep(ctx: MerchantCtx, step: OnboardingStep) {
  if (!ONBOARDING_STEPS.includes(step)) throw new AppError("BAD_REQUEST", "Unknown step");
  await Store.updateOne({ _id: ctx.storeOid }, { $addToSet: { "onboarding.completedSteps": step } });
  if (step === "launch") await Store.updateOne({ _id: ctx.storeOid, "onboarding.completedAt": null }, { $set: { "onboarding.completedAt": new Date() } });
}

/** Merchant-initiated lifecycle changes (publish is in site.service; suspension is platform-only). */
export async function setStoreVisibility(ctx: MerchantCtx, to: "UNPUBLISHED" | "ARCHIVED" | "DRAFT") {
  assertPermission(ctx, to === "ARCHIVED" ? "store.lifecycle" : "store.publish");
  const store = await getStore(ctx);
  if (store.status === "SUSPENDED") throw new AppError("FORBIDDEN", "This store is suspended. Contact support.");
  if (!canStoreTransition(store.status, to)) throw new AppError("BAD_REQUEST", `A ${store.status.toLowerCase()} store cannot be changed to ${to.toLowerCase()}`);
  await Store.updateOne({ _id: ctx.storeOid, status: store.status }, { $set: { status: to } });
  await invalidateTenant(ctx.storeId);
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: `store.${to.toLowerCase()}`, metadata: { from: store.status } });
}

export async function rememberLastStore(userId: string, storeId: string) {
  await User.updateOne({ _id: userId }, { $set: { lastStoreId: new Types.ObjectId(storeId) } });
}
