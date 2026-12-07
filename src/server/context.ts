import "server-only";
import { cache } from "react";
import { Types } from "mongoose";
import { connectDb } from "@/lib/db/connect";
import { AppError, forbidden } from "@/lib/errors";
import { getCurrentUser, type CurrentUser } from "@/server/auth/session";
import { Store, StoreMembership } from "@/models";
import { ROLE_PERMISSIONS, type Permission, type StoreRole } from "@/config/permissions";

/**
 * Authorization context passed into every tenant-scoped service call.
 * Built ONLY on the server from the session + membership; never from client input.
 */
export type MerchantCtx = {
  kind: "merchant";
  storeId: string;
  storeOid: Types.ObjectId;
  userId: string;
  role: StoreRole;
  permissions: ReadonlySet<Permission>;
};

export type PlatformAdminCtx = { kind: "platform"; userId: string };

export function isObjectId(v: unknown): v is string {
  return typeof v === "string" && /^[a-f0-9]{24}$/.test(v);
}

export function oid(v: string): Types.ObjectId {
  if (!isObjectId(v)) throw new AppError("NOT_FOUND", "Not found");
  return new Types.ObjectId(v);
}

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AppError("UNAUTHENTICATED", "Please sign in to continue");
  return user;
}

export async function requireSuperAdmin(): Promise<PlatformAdminCtx> {
  const user = await requireUser();
  if (!user.isSuperAdmin) throw forbidden();
  return { kind: "platform", userId: user.id };
}

/** Loads membership for (user, store). Cached per request. */
const loadMembership = cache(async (userId: string, storeId: string) => {
  await connectDb();
  const m = await StoreMembership.findOne({ storeId: oid(storeId), userId: oid(userId), status: "ACTIVE" }).lean();
  return m ? { role: m.role as StoreRole } : null;
});

/**
 * Requires that the signed-in user is an active member of `storeId` with `permission`.
 * Unknown stores and non-membership both surface as NOT_FOUND to avoid leaking existence.
 */
export async function requireStoreAccess(storeId: string, permission: Permission = "store.view"): Promise<MerchantCtx> {
  const user = await requireUser();
  if (!isObjectId(storeId)) throw new AppError("NOT_FOUND", "Store not found");
  const membership = await loadMembership(user.id, storeId);
  if (!membership) throw new AppError("NOT_FOUND", "Store not found");
  const permissions = new Set(ROLE_PERMISSIONS[membership.role]);
  if (!permissions.has(permission)) throw forbidden();
  return { kind: "merchant", storeId, storeOid: new Types.ObjectId(storeId), userId: user.id, role: membership.role, permissions };
}

export function assertPermission(ctx: MerchantCtx, permission: Permission) {
  if (!ctx.permissions.has(permission)) throw forbidden();
}

/** Builds a context directly (tests, background jobs, internal service-to-service calls). */
export function systemMerchantCtx(storeId: string, userId: string, role: StoreRole = "STORE_OWNER"): MerchantCtx {
  return { kind: "merchant", storeId, storeOid: new Types.ObjectId(storeId), userId, role, permissions: new Set(ROLE_PERMISSIONS[role]) };
}

export async function getStoreForCtx(ctx: MerchantCtx) {
  const store = await Store.findById(ctx.storeOid).lean();
  if (!store) throw new AppError("NOT_FOUND", "Store not found");
  return store;
}
