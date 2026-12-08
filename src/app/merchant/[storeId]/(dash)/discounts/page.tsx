import type { Metadata } from "next";
import { listCoupons, couponPerformance } from "@/server/services/coupon.service";
import { listCollections } from "@/server/services/catalog.service";
import { PageHeader } from "@/components/ui/misc";
import { DiscountManager } from "@/components/merchant/discounts";
import { pageCtx } from "../../../_lib";

export const metadata: Metadata = { title: "Discounts" };

export default async function DiscountsPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "store.view", "/discounts");
  const [coupons, perf, cols] = await Promise.all([listCoupons(ctx), ctx.permissions.has("analytics.view") ? couponPerformance(ctx) : [], listCollections(ctx)]);
  const byId = new Map(perf.map((p) => [String(p._id), p]));
  return (
    <>
      <PageHeader title="Discounts" description="Coupon codes customers enter at checkout. Discounts apply before shipping and COD fees." />
      <DiscountManager
        storeId={storeId}
        canEdit={ctx.permissions.has("discounts.edit")}
        collections={cols.map((c) => ({ id: c.id, name: c.name }))}
        rows={coupons.map((c) => ({
          id: String(c._id),
          code: c.code,
          description: c.description ?? "",
          type: c.type as "PERCENT" | "FIXED",
          value: c.value,
          minSubtotal: c.minSubtotal ?? 0,
          maxDiscount: c.maxDiscount ?? null,
          startsAt: c.startsAt ? new Date(c.startsAt).toISOString() : null,
          endsAt: c.endsAt ? new Date(c.endsAt).toISOString() : null,
          usageLimit: c.usageLimit ?? null,
          perCustomerLimit: c.perCustomerLimit ?? null,
          collectionIds: (c.collectionIds ?? []).map(String),
          productIds: (c.productIds ?? []).map(String),
          firstOrderOnly: !!c.firstOrderOnly,
          active: c.active !== false,
          usedCount: c.usedCount ?? 0,
          discountGiven: byId.get(String(c._id))?.discount ?? null,
        }))}
      />
    </>
  );
}
