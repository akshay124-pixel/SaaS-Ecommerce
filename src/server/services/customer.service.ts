import "server-only";
import { Types } from "mongoose";
import { z } from "zod";
import { AppError, isMongoDuplicate } from "@/lib/errors";
import { env } from "@/lib/env";
import { hashPassword, randomToken, sha256, verifyPassword } from "@/lib/auth/password";
import { rateLimit } from "@/lib/security/rate-limit";
import { Customer, AuthToken, Order, Session, NewsletterSubscriber, ContactMessage } from "@/models";
import { customerRegisterSchema, loginSchema, forgotSchema, resetSchema, emailSchema, phoneSchema, passwordSchema } from "@/features/auth/schemas";
import { addressSchema } from "@/features/checkout/schemas";
import { assertPermission, oid, type MerchantCtx } from "@/server/context";
import { audit } from "@/server/audit";
import { enqueueEmail, notifyMerchantInbox } from "./notification.service";
import { escapeRegex } from "./media.service";
import type { PublicStore } from "./storefront.service";

function storeBaseUrl(store: PublicStore) {
  return store.primaryDomain ? `https://${store.primaryDomain}` : `${env.APP_URL}/store/${store.slug}`;
}

/**
 * Registration. If the email already has a guest profile with orders, we DO NOT attach the
 * new password directly (that would let anyone who knows an email see that person's orders).
 * Instead we email a "set your password" link, proving mailbox ownership first.
 */
export async function registerCustomer(store: PublicStore, raw: unknown, ip: string): Promise<{ customerId: string } | { emailSent: true }> {
  const input = customerRegisterSchema.parse(raw);
  await rateLimit(`c-register:${store.id}:${ip}`, 10, 3600);
  const sid = new Types.ObjectId(store.id);
  const existing = await Customer.findOne({ storeId: sid, email: input.email }).lean();
  if (existing?.registered) throw new AppError("CONFLICT", "An account with this email already exists. Sign in instead.", { email: "Already registered" });
  if (existing) {
    await sendCustomerPasswordLink(store, String(existing._id), existing.email, "finish creating your account");
    return { emailSent: true };
  }
  try {
    const c = await Customer.create({ storeId: sid, email: input.email, name: input.name, passwordHash: await hashPassword(input.password), registered: true });
    return { customerId: String(c._id) };
  } catch (err) {
    if (isMongoDuplicate(err)) throw new AppError("CONFLICT", "An account with this email already exists", { email: "Already registered" });
    throw err;
  }
}

export async function loginCustomer(store: PublicStore, raw: unknown, ip: string): Promise<string> {
  const input = loginSchema.parse(raw);
  await rateLimit(`c-login:${store.id}:${ip}`, 30, 900);
  await rateLimit(`c-login:${store.id}:${sha256(input.email)}`, 10, 900);
  const sid = new Types.ObjectId(store.id);
  const c = await Customer.findOne({ storeId: sid, email: input.email }).select("+passwordHash");
  if (c?.lockedUntil && c.lockedUntil > new Date()) throw new AppError("RATE_LIMITED", "Too many failed attempts. Try again later or reset your password.");
  const ok = await verifyPassword(input.password, c?.registered ? c.passwordHash : null);
  if (!c || !ok) {
    if (c) {
      const fails = c.failedLogins + 1;
      await Customer.updateOne({ _id: c._id, storeId: sid }, { $set: { failedLogins: fails >= 5 ? 0 : fails, lockedUntil: fails >= 5 ? new Date(Date.now() + 15 * 60_000) : null } });
    }
    throw new AppError("UNAUTHENTICATED", "Incorrect email or password");
  }
  if (c.status !== "ACTIVE") throw new AppError("FORBIDDEN", "This account has been disabled. Please contact the store.");
  await Customer.updateOne({ _id: c._id, storeId: sid }, { $set: { failedLogins: 0, lockedUntil: null } });
  return String(c._id);
}

async function sendCustomerPasswordLink(store: PublicStore, customerId: string, email: string, purpose: string) {
  const token = randomToken();
  await AuthToken.create({ tokenHash: sha256(token), purpose: "CUSTOMER_RESET_PASSWORD", customerId, storeId: store.id, expiresAt: new Date(Date.now() + 3600_000) });
  await enqueueEmail({
    storeId: store.id,
    event: "customer.password_link",
    to: email,
    subject: `Set your password — ${store.name}`,
    brand: { name: store.name, supportEmail: store.contact.email },
    title: "Set your password",
    paragraphs: [`Use the link below to ${purpose}. It expires in 1 hour.`, "If you didn't request this, you can ignore this email."],
    cta: { label: "Set password", url: `${storeBaseUrl(store)}/account/reset?token=${token}` },
  });
}

export async function requestCustomerReset(store: PublicStore, raw: unknown, ip: string) {
  const { email } = forgotSchema.parse(raw);
  await rateLimit(`c-forgot:${store.id}:${ip}`, 10, 3600);
  const c = await Customer.findOne({ storeId: new Types.ObjectId(store.id), email, status: "ACTIVE" }).lean();
  if (c) await sendCustomerPasswordLink(store, String(c._id), c.email, "reset your password");
}

export async function resetCustomerPassword(store: PublicStore, raw: unknown) {
  const input = resetSchema.parse(raw);
  const t = await AuthToken.findOneAndUpdate(
    { tokenHash: sha256(input.token), purpose: "CUSTOMER_RESET_PASSWORD", storeId: new Types.ObjectId(store.id), usedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } },
  );
  if (!t?.customerId) throw new AppError("BAD_REQUEST", "This link is invalid or has expired");
  await Customer.updateOne({ _id: t.customerId, storeId: new Types.ObjectId(store.id) }, { $set: { passwordHash: await hashPassword(input.password), registered: true, failedLogins: 0, lockedUntil: null } });
  await Session.deleteMany({ customerId: t.customerId });
  return String(t.customerId);
}

/* ───────────── Customer self-service ───────────── */

export async function getCustomerProfile(storeId: string, customerId: string) {
  return Customer.findOne({ storeId: new Types.ObjectId(storeId), _id: new Types.ObjectId(customerId) }).lean();
}

export async function updateCustomerProfile(storeId: string, customerId: string, raw: unknown) {
  const input = z.object({ name: z.string().trim().min(2).max(100), phone: z.union([z.literal(""), phoneSchema]), acceptsMarketing: z.boolean().default(false) }).parse(raw);
  await Customer.updateOne({ storeId: new Types.ObjectId(storeId), _id: new Types.ObjectId(customerId) }, { $set: input });
}

export async function changeCustomerPassword(storeId: string, customerId: string, current: string, next: string) {
  const parsed = passwordSchema.safeParse(next);
  if (!parsed.success) throw new AppError("VALIDATION", parsed.error.issues[0].message, { next: parsed.error.issues[0].message });
  const c = await Customer.findOne({ storeId: new Types.ObjectId(storeId), _id: new Types.ObjectId(customerId) }).select("+passwordHash");
  if (!c || !(await verifyPassword(current, c.passwordHash))) throw new AppError("BAD_REQUEST", "Current password is incorrect", { current: "Incorrect" });
  c.passwordHash = await hashPassword(parsed.data);
  await c.save();
}

export async function saveAddress(storeId: string, customerId: string, addressId: string | null, raw: unknown) {
  const input = addressSchema.extend({ isDefault: z.boolean().default(false) }).parse(raw);
  const sid = new Types.ObjectId(storeId);
  const cid = new Types.ObjectId(customerId);
  const c = await Customer.findOne({ storeId: sid, _id: cid });
  if (!c) throw new AppError("NOT_FOUND", "Account not found");
  type Addr = { _id: Types.ObjectId; isDefault: boolean } & Record<string, unknown>;
  const addresses = c.addresses as unknown as Addr[];
  if (input.isDefault) addresses.forEach((a) => (a.isDefault = false));
  if (addressId) {
    const a = addresses.find((x) => String(x._id) === addressId);
    if (!a) throw new AppError("NOT_FOUND", "Address not found");
    Object.assign(a, input);
  } else {
    if (addresses.length >= 10) throw new AppError("BAD_REQUEST", "You can save up to 10 addresses");
    c.addresses.push({ ...input, isDefault: input.isDefault || addresses.length === 0 });
  }
  await c.save();
}

export async function deleteAddress(storeId: string, customerId: string, addressId: string) {
  await Customer.updateOne({ storeId: new Types.ObjectId(storeId), _id: new Types.ObjectId(customerId) }, { $pull: { addresses: { _id: oid(addressId) } } });
}

export async function trackRecentlyViewed(storeId: string, customerId: string, productId: string) {
  const sid = new Types.ObjectId(storeId);
  const pid = new Types.ObjectId(productId);
  await Customer.updateOne({ storeId: sid, _id: new Types.ObjectId(customerId) }, { $pull: { recentlyViewed: pid } });
  await Customer.updateOne({ storeId: sid, _id: new Types.ObjectId(customerId) }, { $push: { recentlyViewed: { $each: [pid], $position: 0, $slice: 12 } } });
}

/* ───────────── Merchant customer management ───────────── */

export async function listCustomers(ctx: MerchantCtx, q: { q?: string; page?: number; segment?: string }) {
  assertPermission(ctx, "customers.view");
  const limit = 25;
  const page = Math.max(1, Number(q.page) || 1);
  const filter: Record<string, unknown> = { storeId: ctx.storeOid };
  if (q.segment === "repeat") filter.ordersCount = { $gte: 2 };
  if (q.segment === "registered") filter.registered = true;
  if (q.q) filter.$or = [{ email: { $regex: escapeRegex(q.q), $options: "i" } }, { name: { $regex: escapeRegex(q.q), $options: "i" } }, { phone: { $regex: escapeRegex(q.q) } }];
  const [items, total] = await Promise.all([
    Customer.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select("name email phone ordersCount totalSpent lastOrderAt registered status createdAt").lean(),
    Customer.countDocuments(filter),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

export async function getCustomerDetail(ctx: MerchantCtx, id: string) {
  assertPermission(ctx, "customers.view");
  const c = await Customer.findOne({ storeId: ctx.storeOid, _id: oid(id) }).lean();
  if (!c) throw new AppError("NOT_FOUND", "Customer not found");
  const orders = await Order.find({ storeId: ctx.storeOid, customerId: c._id }).sort({ placedAt: -1 }).limit(50).select("number status paymentStatus total placedAt").lean();
  return { customer: c, orders };
}

export async function updateCustomerAdmin(ctx: MerchantCtx, id: string, raw: unknown) {
  assertPermission(ctx, "customers.edit");
  const input = z.object({ notes: z.string().max(2000), status: z.enum(["ACTIVE", "SUSPENDED"]) }).parse(raw);
  const res = await Customer.updateOne({ storeId: ctx.storeOid, _id: oid(id) }, { $set: input });
  if (!res.matchedCount) throw new AppError("NOT_FOUND", "Customer not found");
  if (input.status === "SUSPENDED") await Session.deleteMany({ customerId: oid(id), storeId: ctx.storeOid });
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "customer.updated", targetId: id, metadata: { status: input.status } });
}

/* ───────────── Engagement: newsletter + contact ───────────── */

export async function subscribeNewsletter(store: PublicStore, rawEmail: string, ip: string) {
  const email = emailSchema.parse(rawEmail);
  await rateLimit(`newsletter:${store.id}:${ip}`, 10, 3600);
  await NewsletterSubscriber.updateOne({ storeId: new Types.ObjectId(store.id), email }, { $setOnInsert: { storeId: new Types.ObjectId(store.id), email } }, { upsert: true });
}

export async function submitContactMessage(store: PublicStore, raw: unknown, ip: string) {
  const input = z.object({ name: z.string().trim().min(2).max(100), email: emailSchema, phone: z.string().trim().max(20).default(""), message: z.string().trim().min(5, "Please write a message").max(3000) }).parse(raw);
  await rateLimit(`contact:${store.id}:${ip}`, 5, 3600);
  await ContactMessage.create({ storeId: new Types.ObjectId(store.id), ...input });
  await notifyMerchantInbox(store.id, "contact_message", `New message from ${input.name}`, input.message.slice(0, 140), "/inbox");
}

export async function listContactMessages(ctx: MerchantCtx) {
  assertPermission(ctx, "customers.view");
  return ContactMessage.find({ storeId: ctx.storeOid }).sort({ createdAt: -1 }).limit(100).lean();
}

export async function listSubscribers(ctx: MerchantCtx) {
  assertPermission(ctx, "customers.view");
  return NewsletterSubscriber.find({ storeId: ctx.storeOid }).sort({ createdAt: -1 }).limit(500).lean();
}

export async function setContactMessageStatus(ctx: MerchantCtx, id: string, status: "NEW" | "READ" | "ARCHIVED") {
  assertPermission(ctx, "customers.edit");
  const res = await ContactMessage.updateOne({ storeId: ctx.storeOid, _id: oid(id) }, { $set: { status } });
  if (!res.matchedCount) throw new AppError("NOT_FOUND", "Message not found");
}
