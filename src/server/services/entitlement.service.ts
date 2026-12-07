import "server-only";
import { connectDb } from "@/lib/db/connect";
import type { ClientSession } from "mongoose";
import { Types } from "mongoose";
import { AppError } from "@/lib/errors";
import { Plan, Subscription, StoreUsage } from "@/models";
import { effectiveFeatures, effectiveStatus, canOperate, type PlanFeatures, type PlanLimits } from "@/features/subscriptions/entitlements";
import type { SubscriptionStatus } from "@/models/platform";

/**
 * Server-side entitlement enforcement. Plan data is read from the subscription's plan
 * snapshot (never from the browser). Quotas use atomic conditional increments on the
 * StoreUsage counter document so concurrent requests cannot exceed a limit.
 */
export const DEFAULT_PLANS = [
  {
    code: "starter", name: "Starter", description: "Everything you need to start selling online.", priceMonthly: 49900, sortOrder: 1,
    features: { customDomain: false, premiumThemes: false, advancedAnalytics: false, advancedBuilder: false, staffAccounts: false, csvImport: true },
    limits: { products: 100, staff: 0, storageMb: 1024, pages: 10 },
  },
  {
    code: "business", name: "Business", description: "For growing brands with a team and their own domain.", priceMonthly: 99900, sortOrder: 2, isDefaultTrialPlan: true,
    features: { customDomain: true, premiumThemes: true, advancedAnalytics: true, advancedBuilder: false, staffAccounts: true, csvImport: true },
    limits: { products: 1000, staff: 3, storageMb: 5120, pages: 25 },
  },
  {
    code: "pro", name: "Pro", description: "Higher limits and advanced tools for established stores.", priceMonthly: 199900, sortOrder: 3,
    features: { customDomain: true, premiumThemes: true, advancedAnalytics: true, advancedBuilder: true, staffAccounts: true, csvImport: true },
    limits: { products: 10000, staff: 10, storageMb: 20480, pages: 40 },
  },
];

export async function ensureDefaultPlans() {
  await connectDb();
  if ((await Plan.estimatedDocumentCount()) > 0) return;
  for (const p of DEFAULT_PLANS) {
    await Plan.updateOne({ code: p.code }, { $setOnInsert: p }, { upsert: true });
  }
}

export function planSnapshot(plan: { _id: unknown; code: string; name: string; priceMonthly: number; features: unknown; limits: unknown; version?: number }) {
  return { planId: plan._id, code: plan.code, name: plan.name, priceMonthly: plan.priceMonthly, features: plan.features, limits: plan.limits, version: plan.version ?? 1 };
}

export type Entitlements = {
  status: SubscriptionStatus;
  storedStatus: SubscriptionStatus;
  planCode: string;
  planName: string;
  features: PlanFeatures;
  limits: PlanLimits;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  graceEndsAt: Date | null;
  canOperate: boolean;
};

export async function getEntitlements(storeId: string): Promise<Entitlements> {
  const sub = await Subscription.findOne({ storeId: new Types.ObjectId(storeId) }).lean();
  if (!sub) {
    return { status: "EXPIRED", storedStatus: "EXPIRED", planCode: "none", planName: "No plan", features: effectiveFeatures({ status: "EXPIRED", trialEndsAt: null, currentPeriodEnd: null, graceEndsAt: null, features: {} as PlanFeatures, limits: {} as PlanLimits }), limits: { products: 0, staff: 0, storageMb: 0, pages: 0 }, trialEndsAt: null, currentPeriodEnd: null, graceEndsAt: null, canOperate: false };
  }
  const state = {
    status: sub.status as SubscriptionStatus,
    trialEndsAt: sub.trialEndsAt ?? null,
    currentPeriodEnd: sub.currentPeriodEnd ?? null,
    graceEndsAt: sub.graceEndsAt ?? null,
    features: sub.plan.features as PlanFeatures,
    limits: sub.plan.limits as PlanLimits,
  };
  const status = effectiveStatus(state);
  return {
    status,
    storedStatus: state.status,
    planCode: sub.plan.code ?? "",
    planName: sub.plan.name ?? "",
    features: effectiveFeatures(state),
    limits: state.limits,
    trialEndsAt: state.trialEndsAt,
    currentPeriodEnd: state.currentPeriodEnd,
    graceEndsAt: state.graceEndsAt,
    canOperate: canOperate(status),
  };
}

export async function assertCanOperate(storeId: string) {
  const e = await getEntitlements(storeId);
  if (!e.canOperate) throw new AppError("LIMIT_EXCEEDED", "Your subscription is not active. Renew your plan to make changes.");
  return e;
}

export async function assertFeature(storeId: string, feature: keyof PlanFeatures, label: string) {
  const e = await assertCanOperate(storeId);
  if (!e.features[feature]) throw new AppError("LIMIT_EXCEEDED", `${label} is not included in your ${e.planName} plan. Upgrade to unlock it.`);
  return e;
}

type QuotaKey = "products" | "staff" | "storageBytes";

/** Atomically reserves `amount` units of a quota. Throws LIMIT_EXCEEDED if it would exceed the plan. */
export async function reserveQuota(storeId: string, key: QuotaKey, amount: number, session?: ClientSession) {
  const e = await assertCanOperate(storeId);
  const limit = key === "products" ? e.limits.products : key === "staff" ? e.limits.staff : e.limits.storageMb * 1024 * 1024;
  const storeOid = new Types.ObjectId(storeId);
  await StoreUsage.updateOne({ storeId: storeOid }, { $setOnInsert: { storeId: storeOid } }, { upsert: true, session });
  if (limit < 0) {
    await StoreUsage.updateOne({ storeId: storeOid }, { $inc: { [key]: amount } }, { session });
    return;
  }
  const res = await StoreUsage.updateOne({ storeId: storeOid, [key]: { $lte: limit - amount } }, { $inc: { [key]: amount } }, { session });
  if (res.modifiedCount !== 1) {
    const what = key === "products" ? `${limit} products` : key === "staff" ? `${limit} staff accounts` : `${e.limits.storageMb} MB of media storage`;
    throw new AppError("LIMIT_EXCEEDED", `Your ${e.planName} plan allows ${what}. Upgrade your plan to add more.`);
  }
}

export async function releaseQuota(storeId: string, key: QuotaKey, amount: number, session?: ClientSession) {
  if (amount <= 0) return;
  // Never go below zero.
  await StoreUsage.updateOne({ storeId: new Types.ObjectId(storeId), [key]: { $gte: amount } }, { $inc: { [key]: -amount } }, { session });
}

export async function getUsage(storeId: string) {
  const u = await StoreUsage.findOne({ storeId: new Types.ObjectId(storeId) }).lean();
  return { products: u?.products ?? 0, staff: u?.staff ?? 0, storageBytes: u?.storageBytes ?? 0 };
}
