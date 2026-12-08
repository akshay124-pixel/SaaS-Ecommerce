import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCartView } from "@/server/services/cart.service";
import { getCustomerProfile } from "@/server/services/customer.service";
import { getCurrentCustomer } from "@/server/auth/session";
import { CheckoutForm, type SavedAddress } from "@/components/storefront/commerce";
import { requireOpenSite, cartOwner, privateMeta } from "../_lib";

export const metadata: Metadata = { title: "Checkout", ...privateMeta };

export default async function CheckoutPage({ params }: { params: Promise<{ site: string }> }) {
  const { site } = await params;
  const { store, ctx, base } = await requireOpenSite(site);
  const customer = await getCurrentCustomer(store.id);
  if (!customer && !store.checkout.guestCheckout) redirect(`${base}/account/login?next=${encodeURIComponent(`${base}/checkout`)}`);

  const view = await getCartView(await cartOwner(store.id));
  if (!view.lines.length || view.hasIssues) redirect(`${base}/cart`);

  const profile = customer ? await getCustomerProfile(store.id, customer.id) : null;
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
    <div className="sf-container py-10 @3xl:py-14">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-sf-heading text-[2em] leading-tight">Checkout</h1>
        {customer ? (
          <p className="text-[0.9em] opacity-70">Signed in as {customer.email}</p>
        ) : (
          <p className="text-[0.9em] opacity-70">
            Have an account?{" "}
            <Link href={`${base}/account/login?next=${encodeURIComponent(`${base}/checkout`)}`} className="underline">
              Sign in
            </Link>
          </p>
        )}
      </div>
      {!store.checkout.codEnabled ? (
        <p role="alert" className="rounded-[var(--sf-radius)] border border-sf-border p-4">
          This store is not accepting orders online right now. Please contact the store to order.
        </p>
      ) : (
        <CheckoutForm base={base} style={ctx.theme.buttons.style} lines={view.lines} initialPricing={view.pricing} defaultEmail={customer?.email ?? ""} signedIn={Boolean(customer)} addresses={addresses} allowNotes={store.checkout.orderNotes} />
      )}
    </div>
  );
}
