import type { Metadata } from "next";
import Link from "next/link";
import { Download, ShoppingBag } from "lucide-react";
import { listOrders } from "@/server/services/order.service";
import { getStore } from "@/server/services/store.service";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/ui/cn";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, PageHeader, Pagination, Table } from "@/components/ui/misc";
import { OrderStatusBadge, PaymentStatusBadge, fmtDateTime } from "@/components/merchant/status";
import { pageCtx, parsePage, withQuery } from "../../../_lib";

export const metadata: Metadata = { title: "Orders" };

type SP = { status?: string; payment?: string; q?: string; from?: string; to?: string; page?: string };

const TABS = [
  { value: undefined, label: "All" },
  { value: "open", label: "To fulfil" },
  { value: "SHIPPED", label: "Shipped" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "RETURN_REQUESTED", label: "Returns" },
  { value: "CANCELLED", label: "Cancelled" },
] as const;

export default async function OrdersPage({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<SP> }) {
  const [{ storeId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx(storeId, "orders.view", "/orders");
  const q = { status: sp.status, payment: sp.payment, q: sp.q?.slice(0, 80), from: sp.from, to: sp.to };
  const [res, store] = await Promise.all([listOrders(ctx, { ...q, page: parsePage(sp.page) }), getStore(ctx)]);
  const base = `/merchant/${storeId}/orders`;
  const sc = res.statusCounts;
  const openCount = (sc.PLACED ?? 0) + (sc.CONFIRMED ?? 0) + (sc.PROCESSING ?? 0) + (sc.PACKED ?? 0);
  const count = (v: string | undefined) => (v === "open" ? openCount : v ? sc[v] ?? 0 : null);
  const filtered = Boolean(sp.q || sp.payment || sp.from || sp.to);
  const exportQs = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <>
      <PageHeader
        title="Orders"
        description={`All times in ${store.timezone}. Cash-on-delivery payments are recorded once collected.`}
        actions={
          ctx.permissions.has("exports") ? (
            <Button asChild variant="outline">
              <a href={`/api/merchant/${storeId}/export/orders${exportQs ? `?${exportQs}` : ""}`}>
                <Download /> Export CSV
              </a>
            </Button>
          ) : null
        }
      />
      <Card>
        <nav aria-label="Order status" className="flex gap-1 overflow-x-auto border-b border-border px-3 pt-2">
          {TABS.map((t) => {
            const active = (sp.status ?? undefined) === t.value;
            const n = count(t.value);
            return (
              <Link key={t.label} href={withQuery(base, { ...sp, status: t.value, page: undefined })} aria-current={active ? "page" : undefined} className={cn("-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap", active ? "border-brand font-medium text-fg" : "border-transparent text-fg-muted hover:text-fg")}>
                {t.label}
                {n ? <span className="ml-1.5 rounded-full bg-surface-2 px-1.5 text-xs tabular-nums">{n}</span> : null}
              </Link>
            );
          })}
        </nav>
        <form method="get" className="flex flex-wrap gap-2 border-b border-border p-3" role="search">
          {sp.status ? <input type="hidden" name="status" value={sp.status} /> : null}
          <Input name="q" defaultValue={sp.q} placeholder="Order #, phone, email or name" className="min-w-48 flex-1" aria-label="Search orders" />
          <Select name="payment" defaultValue={sp.payment ?? ""} className="w-auto" aria-label="Payment status">
            <option value="">Any payment</option>
            <option value="PENDING">COD pending</option>
            <option value="COLLECTED">Collected</option>
            <option value="FAILED">Collection failed</option>
            <option value="REFUNDED">Refunded</option>
          </Select>
          <Input type="date" name="from" defaultValue={sp.from} className="w-auto" aria-label="From date" />
          <Input type="date" name="to" defaultValue={sp.to} className="w-auto" aria-label="To date" />
          <Button type="submit" variant="secondary">
            Filter
          </Button>
          {filtered ? (
            <Button asChild variant="ghost">
              <Link href={withQuery(base, { status: sp.status })}>Clear</Link>
            </Button>
          ) : null}
        </form>
        {res.items.length ? (
          <Table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Status</th>
                <th>Payment</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {res.items.map((o) => (
                <tr key={String(o._id)}>
                  <td>
                    <Link href={`${base}/${String(o._id)}`} className="font-medium text-brand hover:underline">
                      #{o.number}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap text-fg-muted">{fmtDateTime(o.placedAt, store.timezone)}</td>
                  <td>
                    {o.shippingAddress?.name}
                    <span className="block text-xs text-fg-muted">{o.shippingAddress?.city}</span>
                  </td>
                  <td className="tabular-nums">{(o.items ?? []).reduce((n: number, i: { qty?: number | null }) => n + (i.qty ?? 0), 0)}</td>
                  <td>
                    <OrderStatusBadge status={o.status} />
                  </td>
                  <td>
                    <PaymentStatusBadge status={o.paymentStatus} />
                  </td>
                  <td className="text-right tabular-nums">{formatMoney(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon={<ShoppingBag />} title={filtered || sp.status ? "No orders match" : "No orders yet"} description={filtered || sp.status ? "Try another filter." : "When customers place orders they'll appear here."} />
        )}
      </Card>
      <Pagination page={res.page} pages={res.pages} hrefFor={(p) => withQuery(base, { ...sp, page: p })} />
    </>
  );
}
