import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderDetail } from "@/components/storefront/order-detail";
import { loadCustomerOrderView } from "@/components/storefront/order-view";
import { requireCustomerPage, privateMeta } from "../../../_lib";

export const metadata: Metadata = { title: "Order details", ...privateMeta };

export default async function AccountOrderPage({ params }: { params: Promise<{ site: string; id: string }> }) {
  const { site, id } = await params;
  const { store, ctx, base, customer } = await requireCustomerPage(site, `/account/orders/${encodeURIComponent(id)}`);
  const view = await loadCustomerOrderView(store, customer.id, id, null);
  if (!view) notFound();
  return (
    <div className="sf-container sf-container-narrow py-10 @3xl:py-14">
      <Link href={`${base}/account/orders`} className="mb-6 inline-block text-[0.9em] underline-offset-4 hover:underline">
        ← All orders
      </Link>
      <OrderDetail view={view} base={base} style={ctx.theme.buttons.style} accessToken={null} />
    </div>
  );
}
