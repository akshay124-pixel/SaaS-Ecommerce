import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";
import { listCustomers } from "@/server/services/customer.service";
import { getStore } from "@/server/services/store.service";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/ui/cn";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader, Pagination, Table } from "@/components/ui/misc";
import { fmtDate } from "@/components/merchant/status";
import { pageCtx, parsePage, withQuery } from "../../../_lib";

export const metadata: Metadata = { title: "Customers" };

const SEGMENTS = [
  { value: undefined, label: "All" },
  { value: "repeat", label: "Repeat buyers" },
  { value: "registered", label: "Registered" },
] as const;

export default async function CustomersPage({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<{ q?: string; segment?: string; page?: string }> }) {
  const [{ storeId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx(storeId, "customers.view", "/customers");
  const [res, store] = await Promise.all([listCustomers(ctx, { q: sp.q?.slice(0, 80), segment: sp.segment, page: parsePage(sp.page) }), getStore(ctx)]);
  const base = `/merchant/${storeId}/customers`;
  return (
    <>
      <PageHeader title="Customers" description="Everyone who has ordered or created an account. Guest buyers are matched by email." />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <nav aria-label="Segment" className="flex gap-1 rounded-lg bg-surface-2 p-1">
            {SEGMENTS.map((s) => (
              <Link key={s.label} href={withQuery(base, { q: sp.q, segment: s.value })} aria-current={sp.segment === s.value ? "page" : undefined} className={cn("rounded-md px-3 py-1 text-sm", sp.segment === s.value ? "bg-surface font-medium shadow-sm" : "text-fg-muted hover:text-fg")}>
                {s.label}
              </Link>
            ))}
          </nav>
          <form method="get" className="flex flex-1 gap-2" role="search">
            {sp.segment ? <input type="hidden" name="segment" value={sp.segment} /> : null}
            <Input name="q" defaultValue={sp.q} placeholder="Name, email or phone" className="min-w-48 flex-1" aria-label="Search customers" />
            <Button type="submit" variant="secondary">
              Search
            </Button>
          </form>
        </div>
        {res.items.length ? (
          <Table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th className="text-right">Orders</th>
                <th className="text-right">Spent</th>
                <th>Last order</th>
              </tr>
            </thead>
            <tbody>
              {res.items.map((c) => (
                <tr key={String(c._id)}>
                  <td>
                    <Link href={`${base}/${String(c._id)}`} className="font-medium hover:text-brand">
                      {c.name || c.email}
                    </Link>
                    <span className="block text-xs text-fg-muted">
                      {c.email}
                      {c.registered ? " · Account" : " · Guest"}
                    </span>
                    {c.status === "SUSPENDED" ? <Badge tone="danger" className="mt-1">Blocked</Badge> : null}
                  </td>
                  <td className="text-fg-muted">{c.phone || "—"}</td>
                  <td className="text-right tabular-nums">{c.ordersCount}</td>
                  <td className="text-right tabular-nums">{formatMoney(c.totalSpent ?? 0)}</td>
                  <td className="text-fg-muted">{c.lastOrderAt ? fmtDate(c.lastOrderAt, store.timezone) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon={<Users />} title={sp.q || sp.segment ? "No customers match" : "No customers yet"} description="Customers appear after their first order or sign-up." />
        )}
      </Card>
      <Pagination page={res.page} pages={res.pages} hrefFor={(p) => withQuery(base, { ...sp, page: p })} />
    </>
  );
}
