import Link from "next/link";
import { listStoresAdmin } from "@/server/services/platform.service";
import { formatMoney } from "@/lib/money";
import { PageHeader, Pagination, Table, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StoreStatusBadge, SubStatusBadge } from "@/components/admin/status";
import { parsePage, withQuery } from "@/app/merchant/_lib";
import { adminCtx, fmtDate } from "../_lib";

export const metadata = { title: "Stores" };

export default async function AdminStores({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const sp = await searchParams;
  const a = await adminCtx();
  const r = await listStoresAdmin(a, { q: sp.q?.slice(0, 80), status: sp.status, page: parsePage(sp.page) });
  return (
    <>
      <PageHeader title="Stores" description={`${r.total.toLocaleString("en-IN")} store${r.total === 1 ? "" : "s"}`} />
      <form className="flex flex-wrap gap-2" role="search">
        <Input name="q" aria-label="Search stores" placeholder="Name, slug or email" defaultValue={sp.q ?? ""} className="w-64" />
        <Select name="status" aria-label="Store status" defaultValue={sp.status ?? ""} className="w-44">
          <option value="">All statuses</option>
          {["DRAFT", "PUBLISHED", "UNPUBLISHED", "SUSPENDED", "ARCHIVED"].map((s) => (
            <option key={s} value={s}>
              {s.charAt(0) + s.slice(1).toLowerCase()}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>
      <Card>
        {r.items.length ? (
          <Table>
            <thead>
              <tr>
                <th>Store</th>
                <th>Status</th>
                <th>Plan</th>
                <th>Subscription</th>
                <th className="text-right">Products</th>
                <th className="text-right">Orders</th>
                <th className="text-right">GMV</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {r.items.map((s) => (
                <tr key={s.id}>
                  <td>
                    <Link href={`/admin/stores/${s.id}`} className="font-medium hover:underline">
                      {s.name}
                    </Link>
                    {s.isDemo ? <Badge className="ml-2">Demo</Badge> : null}
                    <span className="block text-xs text-fg-muted">/store/{s.slug}</span>
                  </td>
                  <td>
                    <StoreStatusBadge status={s.status} />
                  </td>
                  <td>{s.plan}</td>
                  <td>
                    <SubStatusBadge status={s.subscription} />
                  </td>
                  <td className="text-right tabular-nums">{s.products}</td>
                  <td className="text-right tabular-nums">{s.orders}</td>
                  <td className="text-right tabular-nums">{formatMoney(s.gmv)}</td>
                  <td className="whitespace-nowrap">{fmtDate(s.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="No stores match" />
        )}
      </Card>
      <Pagination page={r.page} pages={r.pages} hrefFor={(p) => withQuery("/admin/stores", { q: sp.q, status: sp.status, page: p })} />
    </>
  );
}
