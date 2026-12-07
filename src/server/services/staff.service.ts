import "server-only";
import { CROSS } from "@/lib/db/tenant-plugin";
import { Types } from "mongoose";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { env } from "@/lib/env";
import { randomToken, sha256 } from "@/lib/auth/password";
import { StoreMembership, MerchantInvitation, User, Store } from "@/models";
import { STORE_ROLES, assignableRoles, ROLE_LABELS, type StoreRole } from "@/config/permissions";
import { emailSchema } from "@/features/auth/schemas";
import { assertPermission, oid, type MerchantCtx } from "@/server/context";
import { audit } from "@/server/audit";
import { assertFeature, reserveQuota, releaseQuota } from "./entitlement.service";
import { enqueueEmail } from "./notification.service";

export async function listStaff(ctx: MerchantCtx) {
  assertPermission(ctx, "store.view");
  const members = await StoreMembership.find({ storeId: ctx.storeOid, status: "ACTIVE" }).lean();
  const users = await User.find({ _id: { $in: members.map((m) => m.userId) } }).select("name email lastLoginAt").lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const invites = await MerchantInvitation.find({ storeId: ctx.storeOid, status: "PENDING", expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).lean();
  return {
    members: members.map((m) => ({ userId: String(m.userId), role: m.role as StoreRole, name: byId.get(String(m.userId))?.name ?? "", email: byId.get(String(m.userId))?.email ?? "", lastLoginAt: byId.get(String(m.userId))?.lastLoginAt?.toISOString() ?? null })),
    invitations: invites.map((i) => ({ id: String(i._id), email: i.email, role: i.role as StoreRole, expiresAt: i.expiresAt.toISOString() })),
    assignable: assignableRoles(ctx.role),
  };
}

export async function inviteStaff(ctx: MerchantCtx, raw: unknown) {
  assertPermission(ctx, "staff.manage");
  const input = z.object({ email: emailSchema, role: z.enum(STORE_ROLES) }).parse(raw);
  if (!assignableRoles(ctx.role).includes(input.role)) throw new AppError("FORBIDDEN", "You cannot assign this role");
  await assertFeature(ctx.storeId, "staffAccounts", "Staff accounts");
  const existingUser = await User.findOne({ email: input.email }).select("_id").lean();
  if (existingUser && (await StoreMembership.exists({ storeId: ctx.storeOid, userId: existingUser._id, status: "ACTIVE" }))) throw new AppError("CONFLICT", "This person is already a member of your store");
  if (await MerchantInvitation.exists({ storeId: ctx.storeOid, email: input.email, status: "PENDING", expiresAt: { $gt: new Date() } })) throw new AppError("CONFLICT", "An invitation is already pending for this email");
  await reserveQuota(ctx.storeId, "staff", 1);
  const token = randomToken();
  await MerchantInvitation.create({ storeId: ctx.storeOid, email: input.email, role: input.role, tokenHash: sha256(token), invitedBy: ctx.userId, expiresAt: new Date(Date.now() + 7 * 86400_000) });
  const store = await Store.findById(ctx.storeOid).select("name").lean();
  await enqueueEmail({
    storeId: ctx.storeId,
    event: "staff.invited",
    to: input.email,
    subject: `You've been invited to manage ${store?.name} on CommerceOS`,
    brand: { name: "CommerceOS" },
    title: `Join ${store?.name}`,
    paragraphs: [`You've been invited as ${ROLE_LABELS[input.role]}. The invitation expires in 7 days.`, "Sign in or create a CommerceOS account with this email address to accept."],
    cta: { label: "Accept invitation", url: `${env.APP_URL}/invite/${token}` },
  });
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "staff.invited", metadata: { role: input.role } });
}

export async function getInvitation(token: string) {
  const inv = await MerchantInvitation.findOne({ tokenHash: sha256(token), status: "PENDING", expiresAt: { $gt: new Date() } }).setOptions(CROSS).lean();
  if (!inv) return null;
  const store = await Store.findById(inv.storeId).select("name").lean();
  return { email: inv.email, role: inv.role as StoreRole, storeName: store?.name ?? "", storeId: String(inv.storeId) };
}

/** The signed-in user's email must match the invitation (prevents token forwarding abuse). */
export async function acceptInvitation(userId: string, token: string) {
  const user = await User.findById(userId).lean();
  if (!user) throw new AppError("UNAUTHENTICATED", "Please sign in");
  const inv = await MerchantInvitation.findOne({ tokenHash: sha256(token), status: "PENDING", expiresAt: { $gt: new Date() } }).setOptions(CROSS).lean();
  if (!inv) throw new AppError("NOT_FOUND", "This invitation is invalid or has expired");
  if (inv.email !== user.email) throw new AppError("FORBIDDEN", `This invitation was sent to ${inv.email}. Sign in with that email to accept it.`);
  await StoreMembership.updateOne({ storeId: inv.storeId, userId: user._id }, { $set: { role: inv.role, status: "ACTIVE", invitedBy: inv.invitedBy } }, { upsert: true });
  await MerchantInvitation.updateOne({ _id: inv._id, storeId: inv.storeId }, { $set: { status: "ACCEPTED", acceptedBy: user._id } });
  await audit({ storeId: String(inv.storeId), actorId: userId, actorType: "MERCHANT", action: "staff.joined", metadata: { role: inv.role } });
  return { storeId: String(inv.storeId) };
}

export async function revokeInvitation(ctx: MerchantCtx, id: string) {
  assertPermission(ctx, "staff.manage");
  const res = await MerchantInvitation.updateOne({ _id: oid(id), storeId: ctx.storeOid, status: "PENDING" }, { $set: { status: "REVOKED" } });
  if (res.modifiedCount) await releaseQuota(ctx.storeId, "staff", 1);
}

async function targetMembership(ctx: MerchantCtx, userId: string) {
  const m = await StoreMembership.findOne({ storeId: ctx.storeOid, userId: oid(userId), status: "ACTIVE" }).lean();
  if (!m) throw new AppError("NOT_FOUND", "Member not found");
  if (m.role === "STORE_OWNER") throw new AppError("FORBIDDEN", "The store owner cannot be changed or removed");
  if (userId === ctx.userId) throw new AppError("FORBIDDEN", "You cannot change your own role");
  // Admins may only manage roles below them (no privilege escalation / lateral admin edits).
  if (!assignableRoles(ctx.role).includes(m.role as StoreRole)) throw new AppError("FORBIDDEN", "You cannot manage this member");
  return m;
}

export async function changeMemberRole(ctx: MerchantCtx, userId: string, role: StoreRole) {
  assertPermission(ctx, "staff.manage");
  if (!assignableRoles(ctx.role).includes(role)) throw new AppError("FORBIDDEN", "You cannot assign this role");
  const m = await targetMembership(ctx, userId);
  await StoreMembership.updateOne({ _id: m._id }, { $set: { role } });
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "staff.role_changed", targetId: userId, metadata: { from: m.role, to: role } });
}

export async function removeMember(ctx: MerchantCtx, userId: string) {
  assertPermission(ctx, "staff.manage");
  const m = await targetMembership(ctx, userId);
  await StoreMembership.updateOne({ _id: m._id }, { $set: { status: "REVOKED" } });
  await releaseQuota(ctx.storeId, "staff", 1);
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "staff.removed", targetId: userId });
}

export type { Types };
