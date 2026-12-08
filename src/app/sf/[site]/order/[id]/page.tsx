import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { getCurrentCustomer } from "@/server/auth/session";
import { OrderDetail } from "@/components/storefront/order-detail";
import { loadCustomerOrderView } from "@/components/storefront/order-view";
import { requireOpenSite, privateMeta } from "../../_lib";

export const metadata: Metadata = { title: "Your order", ...privateMeta };

/**
 * Order status page. Signed-in customers see their own orders; guests need the secret access
 * token from their confirmation link/email (`?t=`). Anything else is a 404, never a 403, so
 * order ids cannot be probed.
 */
export default async function OrderPage({ params, searchParams }: { params: Promise<{ site: string; id: string }>; searchParams: Promise<{ t?: string; placed?: string }> }) {
  const [{ site, id }, sp] = await Promise.all([params, searchParams]);
  const { store, ctx, base } = await requireOpenSite(site);
  const customer = await getCurrentCustomer(store.id);
  const token = typeof sp.t === "string" && sp.t.length <= 100 ? sp.t : null;
  const view = await loadCustomerOrderView(store, customer?.id ?? null, id, token);
  if (!view) notFound();
  return (
    <div className="sf-container-narrow sf-container py-10 @3xl:py-14">
      {sp.placed ? (
        <div className="mb-8 flex items-start gap-3 rounded-[var(--sf-radius)] border border-sf-border bg-sf-surface p-5" role="status">
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-sf-primary" aria-hidden />
          <div>
            <p className="font-sf-heading text-[1.35em]">Thank you, your order is placed!</p>
            <p className="mt-1 opacity-75">
              We&apos;ve emailed a confirmation to {view.email}. You&apos;ll pay in cash when it&apos;s delivered.
              {token ? " Bookmark this page to track your order." : ""}
            </p>
          </div>
        </div>
      ) : null}
      <OrderDetail view={view} base={base} style={ctx.theme.buttons.style} accessToken={token} />
    </div>
  );
}
