import "server-only";
import { CROSS } from "@/lib/db/tenant-plugin";
import { Types } from "mongoose";
import { z } from "zod";
import { withTransaction, connectDb } from "@/lib/db/connect";
import { AppError, isMongoDuplicate } from "@/lib/errors";
import { invalidateTenant } from "@/lib/cache";
import { Plan, Subscription, SubscriptionEvent, BillingRecord, Store, User } from "@/models";
import { effectiveStatus } from "@/features/subscriptions/entitlements";
import type { SubscriptionStatus } from "@/models/platform";
import { assertPermission, type MerchantCtx, type PlatformAdminCtx, oid } from "@/server/context";
import { audit } from "@/server/audit";
import { planSnapshot, getEntitlements, getUsage } from "./entitlement.service";
import { getPlatformSettings } from "./auth.service";
import { enqueueEmail } from "./notification.service";
import { env } from "@/lib/env";

/**
 * Merchant → Start Now subscriptions. Phase 1 billing is MANUAL: a platform admin records a
 * verified offline payment (BillingRecord) which activates/extends the period. No online
 * payment is simulated. A BillingProvider interface exists for a future Razorpay adapter.
 */
export interface BillingProvider {
  name: string;
  createCheckout(storeId: string, planCode: string): Promise<{ url: string }>;
  handleWebhook(payload: unknown, signature: string): Promise<void>;
}

export async function listActivePlans() {
  await connectDb();
  return Plan.find({ status: "ACTIVE" }).sort({ sortOrder: 1 }).lean();
}

export async function getSubscriptionOverview(ctx: MerchantCtx) {
  assertPermission(ctx, "store.view");
  const [sub, ent, usage, plans, events, billing] = await Promise.all([
    Subscription.findOne({ storeId: ctx.storeOid }).lean(),
    getEntitlements(ctx.storeId),
    getUsage(ctx.storeId),
    listActivePlans(),
    SubscriptionEvent.find({ storeId: ctx.storeOid }).sort({ createdAt: -1 }).limit(20).lean(),
    BillingRecord.find({ storeId: ctx.storeOid, status: "RECORDED" }).sort({ createdAt: -1 }).limit(20).lean(),
  ]);
  return { sub, ent, usage, plans, events, billing };
}

/** Merchant asks to change plan; a platform admin applies it after payment verification. */
export async function requestPlanChange(ctx: MerchantCtx, planCode: string, note: string) {
  assertPermission(ctx, "subscription.manage");
  const plan = await Plan.findOne({ code: planCode, status: "ACTIVE" }).lean();
  if (!plan) throw new AppError("NOT_FOUND", "Plan not found");
  const sub = await Subscription.findOne({ storeId: ctx.storeOid }).lean();
  if (!sub) throw new AppError("NOT_FOUND", "Subscription not found");
  if (sub.plan.code === plan.code && sub.status === "ACTIVE") throw new AppError("BAD_REQUEST", "You are already on this plan");
  const kind = plan.priceMonthly >= (sub.plan.priceMonthly ?? 0) ? "UPGRADE" : "DOWNGRADE";
  if (kind === "DOWNGRADE") {
    const usage = await getUsage(ctx.storeId);
    const limits = plan.limits as { products: number; staff: number };
    if (limits.products >= 0 && usage.products > limits.products) throw new AppError("LIMIT_EXCEEDED", `You have ${usage.products} products; ${plan.name} allows ${limits.products}. Archive or delete products first — nothing is deleted automatically.`);
    if (limits.staff >= 0 && usage.staff > limits.staff) throw new AppError("LIMIT_EXCEEDED", `Remove staff accounts to fit within ${plan.name}'s limit of ${limits.staff}.`);
  }
  await Subscription.updateOne({ storeId: ctx.storeOid }, { $set: { pendingChange: { planId: plan._id, planCode: plan.code, kind, requestedAt: new Date(), requestedBy: new Types.ObjectId(ctx.userId), note: note.slice(0, 300) } } });
  await SubscriptionEvent.create({ storeId: ctx.storeOid, type: "change_requested", planCode: plan.code, actorId: ctx.userId, note: kind });
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "subscription.change_requested", metadata: { planCode, kind } });
}

export async function cancelPlanChangeRequest(ctx: MerchantCtx) {
  assertPermission(ctx, "subscription.manage");
  await Subscription.updateOne({ storeId: ctx.storeOid }, { $set: { pendingChange: null } });
}

/* ───────────── Platform admin operations ───────────── */

const recordPaymentSchema = z.object({
  planCode: z.string().min(1).max(40),
  months: z.number().int().min(1).max(24),
  amount: z.number().int().min(0),
  method: z.enum(["OFFLINE_BANK", "OFFLINE_UPI", "OFFLINE_CASH", "OFFLINE_OTHER"]),
  reference: z.string().trim().min(3, "Enter the bank/UPI reference").max(120),
  note: z.string().trim().max(300).default(""),
});

/** Records a verified offline payment and activates/extends the subscription accordingly. */
export async function recordPaymentAndActivate(admin: PlatformAdminCtx, storeId: string, raw: unknown) {
  const input = recordPaymentSchema.parse(raw);
  const sid = oid(storeId);
  const plan = await Plan.findOne({ code: input.planCode }).lean();
  if (!plan) throw new AppError("NOT_FOUND", "Plan not found");
  try {
    await withTransaction(async (session) => {
      const sub = await Subscription.findOne({ storeId: sid }).session(session).lean();
      if (!sub) throw new AppError("NOT_FOUND", "Subscription not found");
      const now = new Date();
      const status = effectiveStatus({ status: sub.status as SubscriptionStatus, trialEndsAt: sub.trialEndsAt ?? null, currentPeriodEnd: sub.currentPeriodEnd ?? null, graceEndsAt: sub.graceEndsAt ?? null });
      const start = status === "ACTIVE" && sub.currentPeriodEnd && sub.currentPeriodEnd > now && sub.plan.code === plan.code ? sub.currentPeriodEnd : now;
      const end = new Date(start);
      end.setMonth(end.getMonth() + input.months);
      await BillingRecord.create([{ storeId: sid, planCode: plan.code, amount: input.amount, method: input.method, reference: input.reference, periodStart: start, periodEnd: end, recordedBy: admin.userId, note: input.note }], { session });
      await Subscription.updateOne({ storeId: sid }, { $set: { plan: planSnapshot(plan), status: "ACTIVE", currentPeriodStart: start, currentPeriodEnd: end, graceEndsAt: null, trialEndsAt: sub.trialEndsAt, pendingChange: null } }, { session });
      await SubscriptionEvent.create([{ storeId: sid, type: "payment_recorded", fromStatus: sub.status, toStatus: "ACTIVE", planCode: plan.code, actorId: admin.userId, note: `${input.months} month(s) · ref ${input.reference}` }], { session });
      await audit({ storeId, category: "PLATFORM", actorId: admin.userId, actorType: "PLATFORM_ADMIN", action: "subscription.payment_recorded", metadata: { planCode: plan.code, amount: input.amount, months: input.months } }, session);
    });
  } catch (err) {
    if (isMongoDuplicate(err)) throw new AppError("CONFLICT", "A payment with this reference was already recorded for this store");
    throw err;
  }
  await invalidateTenant(storeId);
}

export async function extendTrial(admin: PlatformAdminCtx, storeId: string, days: number, reason: string) {
  if (!Number.isInteger(days) || days < 1 || days > 60) throw new AppError("VALIDATION", "Extend by 1–60 days");
  if (reason.trim().length < 3) throw new AppError("VALIDATION", "A reason is required");
  const sid = oid(storeId);
  const sub = await Subscription.findOne({ storeId: sid }).lean();
  if (!sub) throw new AppError("NOT_FOUND", "Subscription not found");
  // Trials can be extended while trialing, or after expiry if the store never paid.
  const everPaid = Boolean(await BillingRecord.exists({ storeId: sid }));
  const eligible = sub.status === "TRIALING" || (sub.status === "EXPIRED" && !everPaid);
  if (!eligible) throw new AppError("BAD_REQUEST", "Only trial subscriptions can be extended");
  const base = sub.trialEndsAt && sub.trialEndsAt > new Date() ? sub.trialEndsAt : new Date();
  const until = new Date(base.getTime() + days * 86400_000);
  await Subscription.updateOne({ storeId: sid }, { $set: { status: "TRIALING", trialEndsAt: until, currentPeriodEnd: until } });
  await SubscriptionEvent.create({ storeId: sid, type: "trial_extended", fromStatus: sub.status, toStatus: "TRIALING", actorId: admin.userId, note: `${days} days: ${reason.slice(0, 200)}` });
  await audit({ storeId, category: "PLATFORM", actorId: admin.userId, actorType: "PLATFORM_ADMIN", action: "subscription.trial_extended", reason, metadata: { days } });
  await invalidateTenant(storeId);
}

/** Admin plan change without payment (e.g. downgrade, complimentary). Data is never deleted. */
export async function changePlan(admin: PlatformAdminCtx, storeId: string, planCode: string, reason: string) {
  if (reason.trim().length < 3) throw new AppError("VALIDATION", "A reason is required");
  const plan = await Plan.findOne({ code: planCode }).lean();
  if (!plan) throw new AppError("NOT_FOUND", "Plan not found");
  const sid = oid(storeId);
  const sub = await Subscription.findOneAndUpdate({ storeId: sid }, { $set: { plan: planSnapshot(plan), pendingChange: null } }).lean();
  if (!sub) throw new AppError("NOT_FOUND", "Subscription not found");
  await SubscriptionEvent.create({ storeId: sid, type: "plan_changed", planCode: plan.code, actorId: admin.userId, note: `${sub.plan.code} → ${plan.code}: ${reason.slice(0, 200)}` });
  await audit({ storeId, category: "PLATFORM", actorId: admin.userId, actorType: "PLATFORM_ADMIN", action: "subscription.plan_changed", reason, metadata: { from: sub.plan.code, to: plan.code } });
  await invalidateTenant(storeId);
}

/* ───────────── Scheduled lifecycle sweep (cron) ───────────── */

export async function runSubscriptionSweep(now = new Date()) {
  await connectDb();
  const settings = await getPlatformSettings();
  const graceMs = (settings.graceDays ?? 7) * 86400_000;
  let changed = 0;
  const expiredTrials = await Subscription.find({ status: "TRIALING", trialEndsAt: { $lt: now } }).setOptions(CROSS).limit(500).lean();
  for (const s of expiredTrials) {
    const r = await Subscription.updateOne({ _id: s._id, storeId: s.storeId, status: "TRIALING" }, { $set: { status: "EXPIRED" } });
    if (r.modifiedCount) {
      changed++;
      await SubscriptionEvent.create({ storeId: s.storeId, type: "trial_expired", fromStatus: "TRIALING", toStatus: "EXPIRED" });
      await notifyOwner(String(s.storeId), "Your Start Now trial has ended", ["Your store is now closed to new orders. Your products, orders and website are safe.", "Choose a plan to reopen your store."]);
    }
  }
  const lapsed = await Subscription.find({ status: "ACTIVE", currentPeriodEnd: { $lt: now } }).setOptions(CROSS).limit(500).lean();
  for (const s of lapsed) {
    const r = await Subscription.updateOne({ _id: s._id, storeId: s.storeId, status: "ACTIVE" }, { $set: { status: "PAST_DUE", graceEndsAt: new Date(s.currentPeriodEnd!.getTime() + graceMs) } });
    if (r.modifiedCount) {
      changed++;
      await SubscriptionEvent.create({ storeId: s.storeId, type: "past_due", fromStatus: "ACTIVE", toStatus: "PAST_DUE" });
      await notifyOwner(String(s.storeId), "Your Start Now subscription is due", [`Please renew within ${settings.graceDays} days to keep your store open.`]);
    }
  }
  const overdue = await Subscription.find({ status: "PAST_DUE", graceEndsAt: { $lt: now } }).setOptions(CROSS).limit(500).lean();
  for (const s of overdue) {
    const r = await Subscription.updateOne({ _id: s._id, storeId: s.storeId, status: "PAST_DUE" }, { $set: { status: "EXPIRED" } });
    if (r.modifiedCount) {
      changed++;
      await SubscriptionEvent.create({ storeId: s.storeId, type: "expired", fromStatus: "PAST_DUE", toStatus: "EXPIRED" });
    }
  }
  for (const s of [...expiredTrials, ...lapsed, ...overdue]) await invalidateTenant(String(s.storeId));
  return { changed };
}

async function notifyOwner(storeId: string, subject: string, paragraphs: string[]) {
  const store = await Store.findById(storeId).select("ownerId name").lean();
  const owner = store ? await User.findById(store.ownerId).select("email").lean() : null;
  if (!owner) return;
  await enqueueEmail({ storeId, event: "subscription.notice", to: owner.email, subject, brand: { name: "Start Now" }, title: subject, paragraphs, cta: { label: "Manage subscription", url: `${env.APP_URL}/merchant/${storeId}/billing` } });
}


/* ───────────── Super Admin billing queue ───────────── */

/** Pending plan-change requests and recent offline payments across all stores (platform admin only). */
export async function listBillingAdmin(_admin: PlatformAdminCtx) {
  await connectDb();
  const [pending, records] = await Promise.all([
    Subscription.find({ pendingChange: { $ne: null } }).setOptions(CROSS).sort({ "pendingChange.requestedAt": 1 }).limit(100).lean(),
    BillingRecord.find({}).setOptions(CROSS).sort({ createdAt: -1 }).limit(50).lean(),
  ]);
  const stores = await Store.find({ _id: { $in: [...pending.map((p) => p.storeId), ...records.map((r) => r.storeId)] } }).select("name slug").lean();
  const name = new Map(stores.map((s) => [String(s._id), s.name]));
  return {
    pending: pending.map((s) => ({
      storeId: String(s.storeId),
      storeName: name.get(String(s.storeId)) ?? "",
      currentPlan: s.plan?.name ?? s.plan?.code ?? "",
      status: effectiveStatus({ status: s.status as SubscriptionStatus, trialEndsAt: s.trialEndsAt ?? null, currentPeriodEnd: s.currentPeriodEnd ?? null, graceEndsAt: s.graceEndsAt ?? null }),
      requestedPlan: s.pendingChange!.planCode ?? "",
      kind: s.pendingChange!.kind ?? "UPGRADE",
      requestedAt: s.pendingChange!.requestedAt?.toISOString() ?? null,
      note: s.pendingChange!.note ?? "",
    })),
    records: records.map((r) => ({ id: String(r._id), storeId: String(r.storeId), storeName: name.get(String(r.storeId)) ?? "", planCode: r.planCode, amount: r.amount, method: r.method, reference: r.reference, periodStart: r.periodStart?.toISOString() ?? null, periodEnd: r.periodEnd?.toISOString() ?? null, createdAt: r.createdAt!.toISOString() })),
  };
}
