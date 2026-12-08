import type { Metadata } from "next";
import { getSettings } from "@/server/services/settings.service";
import { CodSettings } from "@/components/merchant/settings-forms";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "store.settings", "/settings/payments");
  const c = (await getSettings(ctx)).cod;
  return <CodSettings storeId={storeId} initial={{ enabled: c.enabled !== false, minOrder: c.minOrder ?? 0, maxOrder: c.maxOrder ?? 5000000, fee: c.fee ?? 0 }} />;
}
