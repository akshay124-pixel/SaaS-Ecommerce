import type { Metadata } from "next";
import { getSettings } from "@/server/services/settings.service";
import { ShippingSettings } from "@/components/merchant/settings-forms";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "Shipping" };

export default async function ShippingPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "store.settings", "/settings/shipping");
  const sh = (await getSettings(ctx)).shipping;
  return (
    <ShippingSettings
      storeId={storeId}
      initial={{
        flatRate: sh.flatRate ?? 0,
        freeAbove: sh.freeAbove ?? null,
        processingDays: sh.processingDays ?? 2,
        deliveryDaysMin: sh.deliveryDaysMin ?? 3,
        deliveryDaysMax: sh.deliveryDaysMax ?? 7,
        serviceability: sh.serviceability ?? "ALL_INDIA",
        pincodePrefixes: sh.pincodePrefixes ?? [],
        states: sh.states ?? [],
        zones: (sh.zones ?? []).map((z: { name?: string | null; states?: string[]; rate?: number | null; freeAbove?: number | null }) => ({ name: z.name ?? "", states: z.states ?? [], rate: z.rate ?? 0, freeAbove: z.freeAbove ?? null })),
      }}
    />
  );
}
