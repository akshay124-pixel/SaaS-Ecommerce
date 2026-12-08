import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { Types } from "mongoose";
import { connectDb } from "@/lib/db/connect";
import { env } from "@/lib/env";
import { randomToken, sha256 } from "@/lib/auth/password";
import { Session, User, Customer } from "@/models";

/**
 * Opaque, server-side sessions. The cookie holds a random 256-bit token; only its SHA-256 is
 * stored, so a database leak does not yield usable session tokens. Sessions slide on use
 * and are revocable (logout, password change, suspension).
 */
export const PLATFORM_COOKIE = "cos_session";
export const customerCookie = (storeId: string) => `cos_c_${storeId}`;
export const guestCookie = (storeId: string) => `cos_g_${storeId}`;

const PLATFORM_TTL_MS = 7 * 24 * 3600 * 1000;
const CUSTOMER_TTL_MS = 30 * 24 * 3600 * 1000;
const secureCookies = () => env.APP_URL.startsWith("https://");

export async function requestMeta() {
  const h = await headers();
  const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return { ip: fwd || h.get("x-real-ip") || "unknown", userAgent: (h.get("user-agent") ?? "").slice(0, 300) };
}

export async function createPlatformSession(userId: string) {
  await connectDb();
  const token = randomToken();
  const meta = await requestMeta();
  await Session.create({ tokenHash: sha256(token), kind: "platform", userId, expiresAt: new Date(Date.now() + PLATFORM_TTL_MS), ...meta });
  (await cookies()).set(PLATFORM_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: secureCookies(), path: "/", maxAge: PLATFORM_TTL_MS / 1000 });
}

export async function destroyPlatformSession() {
  const jar = await cookies();
  const token = jar.get(PLATFORM_COOKIE)?.value;
  if (token) {
    await connectDb();
    await Session.deleteOne({ tokenHash: sha256(token) });
  }
  jar.delete(PLATFORM_COOKIE);
}

export type CurrentUser = { id: string; email: string; name: string; isSuperAdmin: boolean; emailVerified: boolean; lastStoreId: string | null };

/** Resolves the signed-in platform user (merchant / super admin) for this request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(PLATFORM_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  await connectDb();
  const session = await Session.findOne({ tokenHash: sha256(token), kind: "platform" }).lean();
  if (!session || session.expiresAt < new Date() || !session.userId) return null;
  const user = await User.findById(session.userId).lean();
  if (!user || user.status !== "ACTIVE") return null;
  // Sliding expiry, at most once per hour.
  if (Date.now() - new Date(session.lastSeenAt).getTime() > 3600_000) {
    await Session.updateOne({ _id: session._id }, { $set: { lastSeenAt: new Date(), expiresAt: new Date(Date.now() + PLATFORM_TTL_MS) } });
  }
  return {
    id: String(user._id),
    email: user.email,
    name: user.name,
    isSuperAdmin: user.platformRole === "SUPER_ADMIN",
    emailVerified: Boolean(user.emailVerifiedAt),
    lastStoreId: user.lastStoreId ? String(user.lastStoreId) : null,
  };
});

export async function revokeUserSessions(userId: string, exceptCurrent = false) {
  await connectDb();
  const token = exceptCurrent ? (await cookies()).get(PLATFORM_COOKIE)?.value : undefined;
  await Session.deleteMany({ userId: new Types.ObjectId(userId), ...(token ? { tokenHash: { $ne: sha256(token) } } : {}) });
}

/* ───────────── Storefront customer sessions (per store) ───────────── */

export async function createCustomerSession(storeId: string, customerId: string) {
  await connectDb();
  const token = randomToken();
  const meta = await requestMeta();
  await Session.create({ tokenHash: sha256(token), kind: "customer", customerId, storeId, expiresAt: new Date(Date.now() + CUSTOMER_TTL_MS), ...meta });
  (await cookies()).set(customerCookie(storeId), token, { httpOnly: true, sameSite: "lax", secure: secureCookies(), path: "/", maxAge: CUSTOMER_TTL_MS / 1000 });
}

export async function destroyCustomerSession(storeId: string) {
  const jar = await cookies();
  const token = jar.get(customerCookie(storeId))?.value;
  if (token) {
    await connectDb();
    await Session.deleteOne({ tokenHash: sha256(token), kind: "customer", storeId });
  }
  jar.delete(customerCookie(storeId));
}

/** Signs a customer out everywhere except (optionally) the current browser. */
export async function revokeCustomerSessions(storeId: string, customerId: string, exceptCurrent = false) {
  await connectDb();
  const token = exceptCurrent ? (await cookies()).get(customerCookie(storeId))?.value : undefined;
  await Session.deleteMany({ storeId: new Types.ObjectId(storeId), customerId: new Types.ObjectId(customerId), ...(token ? { tokenHash: { $ne: sha256(token) } } : {}) });
}

export type CurrentCustomer = { id: string; storeId: string; email: string; name: string; phone: string };

export const getCurrentCustomer = cache(async (storeId: string): Promise<CurrentCustomer | null> => {
  const token = (await cookies()).get(customerCookie(storeId))?.value;
  if (!token || token.length > 100) return null;
  await connectDb();
  const session = await Session.findOne({ tokenHash: sha256(token), kind: "customer" }).lean();
  // The session must belong to THIS store: a cookie for store A is useless on store B.
  if (!session || session.expiresAt < new Date() || String(session.storeId) !== storeId || !session.customerId) return null;
  const c = await Customer.findOne({ _id: session.customerId, storeId: session.storeId }).lean();
  if (!c || c.status !== "ACTIVE" || !c.registered) return null;
  return { id: String(c._id), storeId, email: c.email, name: c.name, phone: c.phone };
});

/** Anonymous per-store visitor token used for guest carts and wishlists. */
export async function getGuestToken(storeId: string, create: boolean): Promise<string | null> {
  const jar = await cookies();
  const existing = jar.get(guestCookie(storeId))?.value;
  if (existing && /^[\w-]{20,64}$/.test(existing)) return existing;
  if (!create) return null;
  const token = randomToken(24);
  jar.set(guestCookie(storeId), token, { httpOnly: true, sameSite: "lax", secure: secureCookies(), path: "/", maxAge: 30 * 24 * 3600 });
  return token;
}
