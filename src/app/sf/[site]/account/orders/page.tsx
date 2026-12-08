import type { Metadata } from "next";
import Link from "next/link";
import { listCustomerOrders } from "@/server/services/order.service";
import { ORDER_STATUS_LABEL } from "@/features/orders/state";
import type { OrderStatus } from "@/models/commerce";
import { formatMoney } from "@/lib/money";
import { AccountShell } from "@/components/storefront/account-shell";
import { SfImage } from "@/components/storefront/primitives";
import { requireCustomerPage, privateMeta } from "../../_lib";

export const metadata: Metadata = { title: "Your orders", ...privateMeta };

export default async function OrdersPage({ params, searchParams }: { params: Promise<{ site: string }>; searchParams: Promise<{ page?: string }> }) {
  const [{ site }, sp] = await Promise.all([params, searchParams]);
  const { store, base, customer } = await requireCustomerPage(site, "/account/orders");
  const page = Math.max(1, Math.min(500, Number.parseInt(sp.page ?? "1", 10) || 1));
  const orders = await listCustomerOrders(store.id, customer.id, page);
  const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: store.timezone });
  return (
    <AccountShell base={base} active="/account/orders" title="Your orders" name={customer.name}>
      {orders.length ? (
        <ul className="space-y-3">
          {orders.map((o) => (
            <li key={String(o._id)}>
              <Link href={`${base}/account/orders/${String(o._id)}`} className="flex items-center gap-4 rounded-[var(--sf-radius)] border border-sf-border p-4 hover:border-sf-text/40">
                <SfImage src={o.items[0]?.image} alt="" className="aspect-square w-14 shrink-0 rounded-[calc(var(--sf-radius)*0.5)]" sizes="56px" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    Order #{o.number} <span className="ml-1 text-[0.85em] font-normal opacity-65">{date.format(o.placedAt)}</span>
                  </p>
                  <p className="truncate text-[0.88em] opacity-70">{o.items.map((i: { name?: string | null; qty?: number | null }) => `${i.name} × ${i.qty}`).join(", ")}</p>
                </div>
                <div className="text-right">
                  <p className="tabular-nums">{formatMoney(o.total)}</p>
                  <p className="text-[0.82em] opacity-65">{ORDER_STATUS_LABEL[o.status as OrderStatus]}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="opacity-70">{page > 1 ? "No more orders." : "You haven't placed any orders yet."}</p>
      )}
      <div className="mt-6 flex justify-between text-[0.9em]">
        {page > 1 ? <Link href={`${base}/account/orders?page=${page - 1}`} className="underline">Newer orders</Link> : <span />}
        {orders.length === 20 ? <Link href={`${base}/account/orders?page=${page + 1}`} className="underline">Older orders</Link> : null}
      </div>
    </AccountShell>
  );
}
