import type { Metadata } from "next";
import { getStore } from "@/server/services/store.service";
import { getSettings } from "@/server/services/settings.service";
import { ProfileSettings, BusinessSettings } from "@/components/merchant/settings-forms";
import { StoreVisibility } from "@/components/merchant/store-visibility";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "Settings" };

export default async function GeneralSettingsPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "store.settings", "/settings");
  const [store, s] = await Promise.all([getStore(ctx), getSettings(ctx)]);
  const b = s.business ?? {};
  const a = b.address;
  return (
    <>
      <ProfileSettings storeId={storeId} initial={{ name: store.name, description: store.description ?? "", email: store.email ?? "", phone: store.phone ?? "", timezone: store.timezone ?? "Asia/Kolkata", category: store.category ?? "other" }} />
      <BusinessSettings
        storeId={storeId}
        initial={{
          legalName: b.legalName ?? "",
          gstin: b.gstin ?? "",
          supportEmail: b.supportEmail ?? "",
          supportPhone: b.supportPhone ?? "",
          whatsapp: b.whatsapp ?? "",
          invoicePrefix: b.invoicePrefix ?? "INV",
          address: a ? { name: a.name ?? "", phone: a.phone ?? "", line1: a.line1 ?? "", line2: a.line2 ?? "", landmark: a.landmark ?? "", city: a.city ?? "", state: a.state ?? "", pincode: a.pincode ?? "" } : null,
        }}
      />
      <StoreVisibility storeId={storeId} status={store.status} canPublish={ctx.permissions.has("store.publish")} canArchive={ctx.permissions.has("store.lifecycle")} />
    </>
  );
}
