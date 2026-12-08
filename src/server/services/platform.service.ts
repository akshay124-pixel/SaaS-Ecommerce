import "server-only";
import { notifyMerchantInbox } from "./notification.service";
import { CROSS } from "@/lib/db/tenant-plugin";
import { Types } from "mongoose";
import { z } from "zod";
import { connectDb } from "@/lib/db/connect";
import { AppError, isMongoDuplicate } from "@/lib/errors";
import { invalidateTenant } from "@/lib/cache";
import { Store, User, StoreMembership, Subscription, BillingRecord, Order, Product, MediaAsset, AuditLog, Plan, PlatformSettings, ThemeDefinition, SupportTicket, Session } from "@/models";
import { canStoreTransition } from "@/features/stores/lifecycle";
import { effectiveStatus } from "@/features/subscriptions/entitlements";
import type { StoreStatus, SubscriptionStatus } from "@/models/platform";
import { THEMES } from "@/features/themes/registry";
import { type PlatformAdminCtx, oid, type MerchantCtx, assertPermission } from "@/server/context";
import { audit } from "@/server/audit";
import { escapeRegex } from "./media.service";
import { forgetSiteKey } from "./storefront.service";

const X = CROSS; // platform reporting reads across tenants deliberately

/**
 * Platform metrics. Three money figures are kept strictly apart:
 *  - Subscription collections: BillingRecords (Start Now revenue).
 *  - MRR: normalised monthly price of ACTIVE paid subscriptions.
 *  - Platform GMV: merchants' order value (NOT Start Now income).
 */
export async function platformOverview(_admin: PlatformAdminCtx) {
  await connectDb();
  const since30 = new Date(Date.now() - 30 * 86400_000);
  const [storeStatus, merchants, newMerchants, subs, billing30, billingAll, gmv30, gmvAll, storage] = await Promise.all([
    Store.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    User.countDocuments({ platformRole: null }),
    User.countDocuments({ platformRole: null, createdAt: { $gte: since30 } }),
    Subscription.find({}).setOptions(X).select("status trialEndsAt currentPeriodEnd graceEndsAt plan.priceMonthly plan.code").lean(),
    BillingRecord.aggregate<{ amount: number }>([{ $match: { status: "RECORDED", createdAt: { $gte: since30 } } }, { $group: { _id: null, amount: { $sum: "$amount" } } }]).option(X),
    BillingRecord.aggregate<{ amount: number }>([{ $match: { status: "RECORDED" } }, { $group: { _id: null, amount: { $sum: "$amount" } } }]).option(X),
    Order.aggregate<{ amount: number; n: number }>([{ $match: { placedAt: { $gte: since30 }, status: { $ne: "CANCELLED" } } }, { $group: { _id: null, amount: { $sum: "$total" }, n: { $sum: 1 } } }]).option(X),
    Order.aggregate<{ amount: number; n: number }>([{ $match: { status: { $ne: "CANCELLED" } } }, { $group: { _id: null, amount: { $sum: "$total" }, n: { $sum: 1 } } }]).option(X),
    MediaAsset.aggregate<{ bytes: number }>([{ $match: {} }, { $group: { _id: null, bytes: { $sum: "$bytes" } } }]).option(X),
  ]);
  const byStatus = Object.fromEntries(storeStatus.map((s) => [s._id, s.n])) as Record<string, number>;
  const subCounts: Record<SubscriptionStatus, number> = { TRIALING: 0, ACTIVE: 0, PAST_DUE: 0, EXPIRED: 0, CANCELLED: 0, SUSPENDED: 0 };
  let mrr = 0;
  for (const s of subs) {
    const st = effectiveStatus({ status: s.status as SubscriptionStatus, trialEndsAt: s.trialEndsAt ?? null, currentPeriodEnd: s.currentPeriodEnd ?? null, graceEndsAt: s.graceEndsAt ?? null });
    subCounts[st]++;
    if (st === "ACTIVE" || st === "PAST_DUE") mrr += s.plan?.priceMonthly ?? 0;
  }
  const signups = await User.aggregate<{ _id: string; n: number }>([
    { $match: { platformRole: null, createdAt: { $gte: since30 } } },
    { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } }, n: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);
  return {
    stores: { total: Object.values(byStatus).reduce((a, b) => a + b, 0), byStatus },
    merchants: { total: merchants, new30: newMerchants },
    subscriptions: subCounts,
    revenue: { collections30: billing30[0]?.amount ?? 0, collectionsAll: billingAll[0]?.amount ?? 0, mrr },
    gmv: { last30: gmv30[0]?.amount ?? 0, orders30: gmv30[0]?.n ?? 0, all: gmvAll[0]?.amount ?? 0, ordersAll: gmvAll[0]?.n ?? 0 },
    storageBytes: storage[0]?.bytes ?? 0,
    signups: signups.map((s) => ({ date: s._id, count: s.n })),
  };
}

export async function listStoresAdmin(_admin: PlatformAdminCtx, q: { q?: string; status?: string; page?: number }) {
  await connectDb();
  const limit = 25;
  const page = Math.max(1, Number(q.page) || 1);
  const filter: Record<string, unknown> = {};
  if (q.status && ["DRAFT", "PUBLISHED", "UNPUBLISHED", "SUSPENDED", "ARCHIVED"].includes(q.status)) filter.status = q.status;
  if (q.q) filter.$or = [{ name: { $regex: escapeRegex(q.q), $options: "i" } }, { slug: { $regex: escapeRegex(q.q), $options: "i" } }, { email: { $regex: escapeRegex(q.q), $options: "i" } }];
  const [stores, total] = await Promise.all([Store.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(), Store.countDocuments(filter)]);
  const ids = stores.map((s) => s._id);
  const [subs, orders, products] = await Promise.all([
    Subscription.find({ storeId: { $in: ids } }).setOptions(X).select("storeId status plan.name plan.code trialEndsAt currentPeriodEnd graceEndsAt").lean(),
    Order.aggregate<{ _id: Types.ObjectId; n: number; gmv: number }>([{ $match: { storeId: { $in: ids } } }, { $group: { _id: "$storeId", n: { $sum: 1 }, gmv: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 0, "$total"] } } } }]),
    Product.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { storeId: { $in: ids } } }, { $group: { _id: "$storeId", n: { $sum: 1 } } }]),
  ]);
  const subBy = new Map(subs.map((s) => [String(s.storeId), s]));
  const ordBy = new Map(orders.map((o) => [String(o._id), o]));
  const prodBy = new Map(products.map((p) => [String(p._id), p.n]));
  return {
    items: stores.map((s) => {
      const sub = subBy.get(String(s._id));
      return {
        id: String(s._id), name: s.name, slug: s.slug, category: s.category, status: s.status as StoreStatus, createdAt: s.createdAt!.toISOString(), isDemo: s.isDemo,
        plan: sub?.plan?.name ?? "—",
        subscription: sub ? effectiveStatus({ status: sub.status as SubscriptionStatus, trialEndsAt: sub.trialEndsAt ?? null, currentPeriodEnd: sub.currentPeriodEnd ?? null, graceEndsAt: sub.graceEndsAt ?? null }) : null,
        orders: ordBy.get(String(s._id))?.n ?? 0,
        gmv: ordBy.get(String(s._id))?.gmv ?? 0,
        products: prodBy.get(String(s._id)) ?? 0,
      };
    }),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function storeDetailAdmin(_admin: PlatformAdminCtx, storeId: string) {
  await connectDb();
  const sid = oid(storeId);
  const store = await Store.findById(sid).lean();
  if (!store) throw new AppError("NOT_FOUND", "Store not found");
  const [owner, members, sub, billing, orders, products, audits] = await Promise.all([
    User.findById(store.ownerId).select("name email createdAt status").lean(),
    StoreMembership.countDocuments({ storeId: sid, status: "ACTIVE" }),
    Subscription.findOne({ storeId: sid }).lean(),
    BillingRecord.find({ storeId: sid }).sort({ createdAt: -1 }).limit(20).lean(),
    Order.aggregate<{ n: number; gmv: number }>([{ $match: { storeId: sid } }, { $group: { _id: null, n: { $sum: 1 }, gmv: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 0, "$total"] } } } }]),
    Product.countDocuments({ storeId: sid }),
    AuditLog.find({ storeId: sid }).sort({ createdAt: -1 }).limit(25).lean(),
  ]);
  return { store, owner, members, sub, billing, orders: orders[0] ?? { n: 0, gmv: 0 }, products, audits };
}

/** Suspension blocks storefront + new orders; data and existing orders remain accessible. */
export async function suspendStore(admin: PlatformAdminCtx, storeId: string, reason: string) {
  if (reason.trim().length < 5) throw new AppError("VALIDATION", "Give a reason (min 5 characters)");
  const sid = oid(storeId);
  const store = await Store.findById(sid).lean();
  if (!store) throw new AppError("NOT_FOUND", "Store not found");
  if (!canStoreTransition(store.status, "SUSPENDED")) throw new AppError("BAD_REQUEST", "This store cannot be suspended");
  await Store.updateOne({ _id: sid, status: store.status }, { $set: { status: "SUSPENDED", statusBeforeSuspension: store.status, suspendedReason: reason.slice(0, 500) } });
  await invalidateTenant(storeId);
  await forgetSiteKey({ slug: store.slug });
  await audit({ storeId, category: "PLATFORM", actorId: admin.userId, actorType: "PLATFORM_ADMIN", action: "store.suspended", reason });
}

export async function restoreStore(admin: PlatformAdminCtx, storeId: string, reason: string) {
  if (reason.trim().length < 5) throw new AppError("VALIDATION", "Give a reason (min 5 characters)");
  const sid = oid(storeId);
  const store = await Store.findById(sid).lean();
  if (!store || store.status !== "SUSPENDED") throw new AppError("BAD_REQUEST", "Store is not suspended");
  const back = (store.statusBeforeSuspension as StoreStatus | null) ?? "DRAFT";
  await Store.updateOne({ _id: sid, status: "SUSPENDED" }, { $set: { status: back, statusBeforeSuspension: null, suspendedReason: null } });
  await invalidateTenant(storeId);
  await audit({ storeId, category: "PLATFORM", actorId: admin.userId, actorType: "PLATFORM_ADMIN", action: "store.restored", reason, metadata: { to: back } });
}

export async function listMerchants(_admin: PlatformAdminCtx, q: { q?: string; page?: number }) {
  await connectDb();
  const limit = 25;
  const page = Math.max(1, Number(q.page) || 1);
  const filter: Record<string, unknown> = {};
  if (q.q) filter.$or = [{ email: { $regex: escapeRegex(q.q), $options: "i" } }, { name: { $regex: escapeRegex(q.q), $options: "i" } }];
  const [users, total] = await Promise.all([User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select("name email status platformRole createdAt lastLoginAt emailVerifiedAt").lean(), User.countDocuments(filter)]);
  const memberships = await StoreMembership.find({ userId: { $in: users.map((u) => u._id) }, status: "ACTIVE" }).lean();
  const stores = await Store.find({ _id: { $in: memberships.map((m) => m.storeId) } }).select("name slug status").lean();
  const storeBy = new Map(stores.map((s) => [String(s._id), s]));
  return {
    items: users.map((u) => ({
      id: String(u._id), name: u.name, email: u.email, status: u.status, isAdmin: u.platformRole === "SUPER_ADMIN", createdAt: u.createdAt!.toISOString(), lastLoginAt: u.lastLoginAt?.toISOString() ?? null, verified: Boolean(u.emailVerifiedAt),
      stores: memberships.filter((m) => String(m.userId) === String(u._id)).map((m) => ({ id: String(m.storeId), role: m.role, name: storeBy.get(String(m.storeId))?.name ?? "", status: storeBy.get(String(m.storeId))?.status ?? "" })),
    })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function setMerchantStatus(admin: PlatformAdminCtx, userId: string, status: "ACTIVE" | "SUSPENDED", reason: string) {
  if (reason.trim().length < 5) throw new AppError("VALIDATION", "Give a reason (min 5 characters)");
  if (userId === admin.userId) throw new AppError("FORBIDDEN", "You cannot change your own account status");
  const u = await User.findById(oid(userId)).lean();
  if (!u) throw new AppError("NOT_FOUND", "User not found");
  if (u.platformRole === "SUPER_ADMIN") throw new AppError("FORBIDDEN", "Platform administrators are managed with the admin CLI");
  await User.updateOne({ _id: u._id }, { $set: { status } });
  if (status === "SUSPENDED") await Session.deleteMany({ userId: u._id });
  await audit({ category: "PLATFORM", actorId: admin.userId, actorType: "PLATFORM_ADMIN", action: `merchant.${status.toLowerCase()}`, targetType: "User", targetId: userId, reason });
}

/* ───────────── Plans ───────────── */

export const planInputSchema = z.object({
  code: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,30}$/),
  name: z.string().trim().min(2).max(40),
  description: z.string().trim().max(200).default(""),
  priceMonthly: z.number().int().min(0).max(100_000_000),
  sortOrder: z.number().int().min(0).max(100).default(0),
  isDefaultTrialPlan: z.boolean().default(false),
  features: z.object({ customDomain: z.boolean(), premiumThemes: z.boolean(), advancedAnalytics: z.boolean(), advancedBuilder: z.boolean(), staffAccounts: z.boolean(), csvImport: z.boolean() }),
  limits: z.object({ products: z.number().int().min(-1).max(1_000_000), staff: z.number().int().min(-1).max(1000), storageMb: z.number().int().min(-1).max(1_000_000), pages: z.number().int().min(-1).max(40) }),
});

/** Plan edits bump `version`; existing subscriptions keep their snapshot until re-assigned. */
export async function savePlan(admin: PlatformAdminCtx, id: string | null, raw: unknown) {
  const input = planInputSchema.parse(raw);
  try {
    if (input.isDefaultTrialPlan) await Plan.updateMany({}, { $set: { isDefaultTrialPlan: false } });
    if (id) {
      const res = await Plan.updateOne({ _id: oid(id) }, { $set: input, $inc: { version: 1 } });
      if (!res.matchedCount) throw new AppError("NOT_FOUND", "Plan not found");
    } else {
      const p = await Plan.create(input);
      id = String(p._id);
    }
  } catch (err) {
    if (isMongoDuplicate(err)) throw new AppError("CONFLICT", "A plan with this code already exists", { code: "Already exists" });
    throw err;
  }
  await audit({ category: "PLATFORM", actorId: admin.userId, actorType: "PLATFORM_ADMIN", action: "plan.saved", targetId: id, metadata: { code: input.code, price: input.priceMonthly } });
  return { id };
}

export async function setPlanStatus(admin: PlatformAdminCtx, id: string, status: "ACTIVE" | "ARCHIVED") {
  await Plan.updateOne({ _id: oid(id) }, { $set: { status } });
  await audit({ category: "PLATFORM", actorId: admin.userId, actorType: "PLATFORM_ADMIN", action: `plan.${status.toLowerCase()}`, targetId: id });
}

export async function listPlansAdmin() {
  await connectDb();
  const plans = await Plan.find({}).sort({ sortOrder: 1 }).lean();
  const counts = await Subscription.aggregate<{ _id: string; n: number }>([{ $match: {} }, { $group: { _id: "$plan.code", n: { $sum: 1 } } }]).option(X);
  const by = new Map(counts.map((c) => [c._id, c.n]));
  return plans.map((p) => ({ ...p, id: String(p._id), subscribers: by.get(p.code) ?? 0 }));
}

/* ───────────── Themes ───────────── */

export async function listThemesAdmin() {
  await connectDb();
  const defs = await ThemeDefinition.find({}).lean();
  const by = new Map(defs.map((d) => [d.themeId, d]));
  const usage = await Store.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$themeId", n: { $sum: 1 } } }]);
  const used = new Map(usage.map((u) => [u._id, u.n]));
  return THEMES.map((t) => ({ id: t.id, name: t.name, tagline: t.tagline, version: t.version, premium: by.get(t.id)?.premium ?? t.premium, enabled: by.get(t.id)?.enabled ?? true, deprecated: by.get(t.id)?.deprecated ?? false, stores: used.get(t.id) ?? 0 }));
}

export async function updateThemeDefinition(admin: PlatformAdminCtx, themeId: string, patch: { enabled?: boolean; premium?: boolean; deprecated?: boolean }) {
  if (!THEMES.some((t) => t.id === themeId)) throw new AppError("NOT_FOUND", "Theme not found");
  const set = z.object({ enabled: z.boolean().optional(), premium: z.boolean().optional(), deprecated: z.boolean().optional() }).parse(patch);
  await ThemeDefinition.updateOne({ themeId }, { $set: set, $setOnInsert: { themeId } }, { upsert: true });
  await audit({ category: "PLATFORM", actorId: admin.userId, actorType: "PLATFORM_ADMIN", action: "theme.updated", targetId: themeId, metadata: set });
}

/* ───────────── Platform settings ───────────── */

export const platformSettingsSchema = z.object({
  brandName: z.string().trim().min(2).max(40),
  supportEmail: z.union([z.literal(""), z.string().trim().email()]),
  supportPhone: z.string().trim().max(20),
  trialDays: z.number().int().min(0).max(90),
  graceDays: z.number().int().min(0).max(30),
  registrationOpen: z.boolean(),
  maintenanceNotice: z.string().trim().max(300),
  announcement: z.string().trim().max(300),
});

export async function updatePlatformSettings(admin: PlatformAdminCtx, raw: unknown) {
  const input = platformSettingsSchema.parse(raw);
  await PlatformSettings.updateOne({ key: "platform" }, { $set: input }, { upsert: true });
  await audit({ category: "PLATFORM", actorId: admin.userId, actorType: "PLATFORM_ADMIN", action: "platform.settings_updated" });
}

/* ───────────── Audit ───────────── */

export async function listAuditLogs(_admin: PlatformAdminCtx, q: { category?: string; action?: string; page?: number }) {
  await connectDb();
  const limit = 50;
  const page = Math.max(1, Number(q.page) || 1);
  const filter: Record<string, unknown> = {};
  if (q.category && ["STORE", "PLATFORM", "SECURITY"].includes(q.category)) filter.category = q.category;
  if (q.action) filter.action = { $regex: `^${escapeRegex(q.action)}` };
  const [items, total] = await Promise.all([AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(), AuditLog.countDocuments(filter)]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

/* ───────────── Support tickets ───────────── */

export async function openTicket(ctx: MerchantCtx, raw: unknown) {
  assertPermission(ctx, "store.view");
  const input = z.object({ subject: z.string().trim().min(3).max(160), body: z.string().trim().min(5).max(5000), priority: z.enum(["LOW", "NORMAL", "HIGH"]).default("NORMAL") }).parse(raw);
  const t = await SupportTicket.create({ storeId: ctx.storeOid, openedBy: ctx.userId, subject: input.subject, priority: input.priority, messages: [{ authorId: new Types.ObjectId(ctx.userId), authorType: "MERCHANT", body: input.body }] });
  return { id: String(t._id) };
}

export async function listMyTickets(ctx: MerchantCtx) {
  assertPermission(ctx, "store.view");
  return SupportTicket.find({ storeId: ctx.storeOid }).sort({ updatedAt: -1 }).limit(50).select("-adminNotes").lean();
}

export async function replyTicketMerchant(ctx: MerchantCtx, id: string, body: string) {
  assertPermission(ctx, "store.view");
  const text = body.trim().slice(0, 5000);
  if (text.length < 2) throw new AppError("VALIDATION", "Write a message");
  const res = await SupportTicket.updateOne({ _id: oid(id), storeId: ctx.storeOid, status: { $ne: "CLOSED" } }, { $push: { messages: { authorId: new Types.ObjectId(ctx.userId), authorType: "MERCHANT", body: text } }, $set: { status: "OPEN" } });
  if (!res.matchedCount) throw new AppError("NOT_FOUND", "Ticket not found");
}

export async function listTicketsAdmin(_admin: PlatformAdminCtx, status?: string) {
  await connectDb();
  const filter: Record<string, unknown> = {};
  if (status && ["OPEN", "PENDING", "RESOLVED", "CLOSED"].includes(status)) filter.status = status;
  const tickets = await SupportTicket.find(filter).setOptions(X).sort({ updatedAt: -1 }).limit(100).lean();
  const stores = await Store.find({ _id: { $in: tickets.map((t) => t.storeId) } }).select("name slug").lean();
  const by = new Map(stores.map((s) => [String(s._id), s]));
  return tickets.map((t) => ({ ...t, id: String(t._id), storeName: by.get(String(t.storeId))?.name ?? "" }));
}

export async function updateTicketAdmin(admin: PlatformAdminCtx, id: string, raw: unknown) {
  const input = z.object({ reply: z.string().trim().max(5000).default(""), status: z.enum(["OPEN", "PENDING", "RESOLVED", "CLOSED"]), adminNotes: z.string().max(5000).default("") }).parse(raw);
  const update: Record<string, unknown> = { $set: { status: input.status, adminNotes: input.adminNotes } };
  if (input.reply) update.$push = { messages: { authorId: new Types.ObjectId(admin.userId), authorType: "PLATFORM", body: input.reply } };
  const t = await SupportTicket.findOneAndUpdate({ _id: oid(id) }, update).setOptions(X).select("storeId subject").lean();
  if (!t) throw new AppError("NOT_FOUND", "Ticket not found");
  if (input.reply) await notifyMerchantInbox(String(t.storeId), "support_reply", `Support replied: ${t.subject}`.slice(0, 160), "", "/support");
  await audit({ category: "PLATFORM", actorId: admin.userId, actorType: "PLATFORM_ADMIN", action: "support.ticket_updated", targetId: id, metadata: { status: input.status } });
}
