import type { Metadata } from "next";
import { getSettings } from "@/server/services/settings.service";
import { CheckoutSettings } from "@/components/merchant/settings-forms";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "Checkout settings" };

export default async function CheckoutSettingsPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "store.settings", "/settings/checkout");
  const s = await getSettings(ctx);
  return (
    <CheckoutSettings
      storeId={storeId}
      initial={{
        guestCheckout: s.checkout?.guestCheckout !== false,
        orderNotes: s.checkout?.orderNotes !== false,
        returnsEnabled: !!s.returns?.enabled,
        returnWindowDays: s.returns?.windowDays ?? 7,
        customerCanCancelUntil: s.cancellation?.customerCanCancelUntil ?? "CONFIRMED",
        reviewsEnabled: s.reviews?.enabled !== false,
        reviewsAutoApprove: !!s.reviews?.autoApprove,
        orderEmailsToMerchant: s.notifications?.orderEmailsToMerchant !== false,
        lowStockEmails: s.notifications?.lowStockEmails !== false,
      }}
    />
  );
}
