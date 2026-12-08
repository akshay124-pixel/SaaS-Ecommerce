import Link from "next/link";
import { listMerchants } from "@/server/services/platform.service";
import { PageHeader, Pagination, Table, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MerchantStatusButton } from "@/components/admin/store-actions";
import { parsePage, withQuery } from "@/app/merchant/_lib";
import { adminCtx, fmtDate } from "../_lib";

export const metadata = { title: "Merchants" };

export default async function AdminMerchants({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const a = await adminCtx();
  const r = await listMerchants(a, { q: sp.q?.slice(0, 80), page: parsePage(sp.page) });
  return (
    <>
      <PageHeader title="Merchants" description={`${r.total.toLocaleString("en-IN")} account${r.total === 1 ? "" : "s"}`} />
      <form className="flex gap-2" role="search">
        <Input name="q" aria-label="Search merchants" placeholder="Name or email" defaultValue={sp.q ?? ""} className="w-64" />
        <Button type="submit" variant="outline">Search</Button>
      </form>
      <Card>
        {r.items.length ? (
          <Table>
            <thead>
              <tr>
                <th>Account</th>
                <th>Stores</th>
                <th>Status</th>
                <th>Joined</th>
                <th>Last sign-in</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {r.items.map((u) => (
                <tr key={u.id}>
                  <td>
                    <span className="font-medium">{u.name}</span> {u.isAdmin ? <Badge tone="brand">Admin</Badge> : null}
                    <span className="block text-xs text-fg-muted">
                      {u.email} {u.verified ? "" : "· unverified"}
                    </span>
                  </td>
                  <td>
                    {u.stores.length
                      ? u.stores.map((s) => (
                          <Link key={s.id} href={`/admin/stores/${s.id}`} className="block text-sm hover:underline">
                            {s.name} <span className="text-xs text-fg-muted">({s.role.toLowerCase()})</span>
                          </Link>
                        ))
                      : <span className="text-fg-subtle">—</span>}
                  </td>
                  <td>{u.status === "ACTIVE" ? <Badge tone="success">Active</Badge> : <Badge tone="danger">{u.status.charAt(0) + u.status.slice(1).toLowerCase()}</Badge>}</td>
                  <td className="whitespace-nowrap">{fmtDate(u.createdAt)}</td>
                  <td className="whitespace-nowrap">{fmtDate(u.lastLoginAt)}</td>
                  <td className="text-right">{u.isAdmin ? <span className="text-xs text-fg-subtle">Managed via CLI</span> : <MerchantStatusButton userId={u.id} name={u.name} suspended={u.status === "SUSPENDED"} />}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="No accounts match" />
        )}
      </Card>
      <Pagination page={r.page} pages={r.pages} hrefFor={(p) => withQuery("/admin/merchants", { q: sp.q, page: p })} />
    </>
  );
}
