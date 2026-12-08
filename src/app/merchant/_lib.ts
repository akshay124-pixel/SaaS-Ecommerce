import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { AppError } from "@/lib/errors";
import { env } from "@/lib/env";
import { requireStoreAccess, type MerchantCtx } from "@/server/context";
import type { Permission } from "@/config/permissions";
import { Store, DomainMapping } from "@/models";
import { connectDb } from "@/lib/db/connect";

/**
 * Page-level access for /merchant/[storeId]/…: signed-out → sign in; not a member → 404;
 * member without the permission → a "no access" page. Never trusts anything but the session.
 */
export async function pageCtx(storeId: string, permission: Permission = "store.view", path = ""): Promise<MerchantCtx> {
  try {
    return await requireStoreAccess(storeId, permission);
  } catch (e) {
    if (e instanceof AppError) {
      if (e.code === "UNAUTHENTICATED") redirect(`/login?next=${encodeURIComponent(`/merchant/${storeId}${path}`)}`);
      if (e.code === "FORBIDDEN") redirect(`/merchant/${storeId}/no-access`);
      notFound();
    }
    throw e;
  }
}

/** Public URL of the storefront (verified primary domain, else the platform path). */
export const storefrontUrl = cache(async (storeId: string) => {
  await connectDb();
  const [store, domain] = await Promise.all([
    Store.findById(storeId).select("slug").lean(),
    DomainMapping.findOne({ storeId, status: "VERIFIED", isPrimary: true }).select("hostname").lean(),
  ]);
  if (domain) return `https://${domain.hostname}`;
  return `${env.APP_URL}/store/${store?.slug ?? ""}`;
});

export function parsePage(v: string | undefined) {
  return Math.max(1, Math.min(10_000, Number.parseInt(v ?? "1", 10) || 1));
}

/** Builds a query-string href preserving other params (for filters / pagination links). */
export function withQuery(path: string, params: Record<string, string | number | undefined | null>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}
