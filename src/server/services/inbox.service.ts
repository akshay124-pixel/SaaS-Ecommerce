import "server-only";
import { InboxItem } from "@/models";
import { oid, type MerchantCtx } from "@/server/context";

/** Merchant in-app notifications (new orders, low stock, return requests…). */
export async function listInbox(ctx: MerchantCtx, limit = 30) {
  const items = await InboxItem.find({ storeId: ctx.storeOid }).sort({ createdAt: -1 }).limit(Math.min(100, limit)).lean();
  return items.map((i) => ({ id: String(i._id), type: i.type, title: i.title, body: i.body ?? "", href: i.href ?? null, read: Boolean(i.readAt), createdAt: new Date(i.createdAt).toISOString() }));
}

export async function unreadInboxCount(ctx: MerchantCtx) {
  return InboxItem.countDocuments({ storeId: ctx.storeOid, readAt: null });
}

export async function markInboxRead(ctx: MerchantCtx, id: string | "all") {
  const filter = id === "all" ? { storeId: ctx.storeOid, readAt: null } : { storeId: ctx.storeOid, _id: oid(id) };
  await InboxItem.updateMany(filter, { $set: { readAt: new Date() } });
}
