import Link from "next/link";
import { listAuditLogs } from "@/server/services/platform.service";
import { PageHeader, Pagination, Table, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { parsePage, withQuery } from "@/app/merchant/_lib";
import { adminCtx, fmtDateTime } from "../_lib";

export const metadata = { title: "Audit log" };

export default async function AdminAudit({ searchParams }: { searchParams: Promise<{ category?: string; action?: string; page?: string }> }) {
  const sp = await searchParams;
  const a = await adminCtx();
  const r = await listAuditLogs(a, { category: sp.category, action: sp.action?.slice(0, 60), page: parsePage(sp.page) });
  return (
    <>
      <PageHeader title="Audit log" description="Append-only record of security, platform and store actions." />
      <form className="flex flex-wrap gap-2" role="search">
        <Select name="category" aria-label="Category" defaultValue={sp.category ?? ""} className="w-40">
          <option value="">All categories</option>
          <option value="SECURITY">Security</option>
          <option value="PLATFORM">Platform</option>
          <option value="STORE">Store</option>
        </Select>
        <Input name="action" aria-label="Action prefix" placeholder="Action starts with… e.g. order." defaultValue={sp.action ?? ""} className="w-64" />
        <Button type="submit" variant="outline">Filter</Button>
      </form>
      <Card>
        {r.items.length ? (
          <Table>
            <thead>
              <tr><th>When</th><th>Category</th><th>Action</th><th>Actor</th><th>Store</th><th>Reason</th></tr>
            </thead>
            <tbody>
              {r.items.map((l) => (
                <tr key={String(l._id)}>
                  <td className="whitespace-nowrap">{fmtDateTime(l.createdAt)}</td>
                  <td>{l.category}</td>
                  <td className="font-mono text-xs">{l.action}</td>
                  <td>{l.actorType}</td>
                  <td>{l.storeId ? <Link className="text-xs hover:underline" href={`/admin/stores/${String(l.storeId)}`}>{String(l.storeId).slice(-6)}</Link> : "—"}</td>
                  <td className="max-w-xs truncate">{l.reason ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="No entries" />
        )}
      </Card>
      <Pagination page={r.page} pages={r.pages} hrefFor={(p) => withQuery("/admin/audit", { category: sp.category, action: sp.action, page: p })} />
    </>
  );
}
