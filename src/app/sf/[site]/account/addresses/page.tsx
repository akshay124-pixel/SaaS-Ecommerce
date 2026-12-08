import type { Metadata } from "next";
import { getCustomerProfile } from "@/server/services/customer.service";
import { AccountShell } from "@/components/storefront/account-shell";
import { AddressBook, type SavedAddress } from "@/components/storefront/commerce";
import { requireCustomerPage, privateMeta } from "../../_lib";

export const metadata: Metadata = { title: "Addresses", ...privateMeta };

export default async function AddressesPage({ params }: { params: Promise<{ site: string }> }) {
  const { site } = await params;
  const { store, ctx, base, customer } = await requireCustomerPage(site, "/account/addresses");
  const profile = await getCustomerProfile(store.id, customer.id);
  const addresses: SavedAddress[] = (profile?.addresses ?? []).map((a: Record<string, unknown>) => ({
    id: String(a._id),
    name: String(a.name ?? ""),
    phone: String(a.phone ?? ""),
    line1: String(a.line1 ?? ""),
    line2: String(a.line2 ?? ""),
    landmark: String(a.landmark ?? ""),
    city: String(a.city ?? ""),
    state: String(a.state ?? ""),
    pincode: String(a.pincode ?? ""),
    isDefault: Boolean(a.isDefault),
  }));
  return (
    <AccountShell base={base} active="/account/addresses" title="Addresses" name={customer.name}>
      <AddressBook addresses={addresses} style={ctx.theme.buttons.style} />
    </AccountShell>
  );
}
