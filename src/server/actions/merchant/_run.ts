import "server-only";
import { refresh } from "next/cache";
import { runAction, type ActionResult } from "@/lib/errors";
import { requireStoreAccess, type MerchantCtx } from "@/server/context";
import type { Permission } from "@/config/permissions";

/**
 * Every merchant server action goes through here:
 *  1. the store id from the client is only a *selector* — access is re-derived from the session
 *     and the user's membership (unknown / foreign stores → NOT_FOUND),
 *  2. the permission is checked before the service runs (services check again),
 *  3. on success the current route is re-rendered with fresh data.
 */
export async function merchant<T>(storeId: unknown, permission: Permission, fn: (ctx: MerchantCtx) => Promise<T>): Promise<ActionResult<T>> {
  const res = await runAction(async () => fn(await requireStoreAccess(String(storeId ?? ""), permission)));
  if (res.ok) refresh();
  return res;
}

/** Same access rules, but for lookups (pickers, searches): no route refresh. */
export async function merchantRead<T>(storeId: unknown, permission: Permission, fn: (ctx: MerchantCtx) => Promise<T>): Promise<ActionResult<T>> {
  return runAction(async () => fn(await requireStoreAccess(String(storeId ?? ""), permission)));
}
