import type { Metadata } from "next";
import Link from "next/link";
import { inventoryOverview } from "@/server/services/inventory.service";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader, Pagination } from "@/components/ui/misc";
import { InventoryTable } from "@/components/merchant/inventory-table";
import { cn } from "@/lib/ui/cn";
import { pageCtx, parsePage, withQuery } from "../../../_lib";

export const metadata: Metadata = { title: "Inventory" };

const FILTERS = [
  { value: "all", label: "All" },
  { value: "low", label: "Low stock" },
  { value: "out", label: "Out of stock" },
] as const;

export default async function InventoryPage({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<{ filter?: string; q?: string; page?: string }> }) {
  const [{ storeId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx(storeId, "products.view", "/inventory");
  const filter = sp.filter === "low" || sp.filter === "out" ? sp.filter : "all";
  const page = parsePage(sp.page);
  const res = await inventoryOverview(ctx, { filter, q: sp.q?.slice(0, 80), page });
  const base = `/merchant/${storeId}/inventory`;
  return (
    <>
      <PageHeader title="Inventory" description="Stock on hand per variant. Reserved units belong to open orders and are released if an order is cancelled." />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <nav aria-label="Stock filter" className="flex gap-1 rounded-lg bg-surface-2 p-1">
            {FILTERS.map((f) => (
              <Link key={f.value} href={withQuery(base, { q: sp.q, filter: f.value === "all" ? undefined : f.value })} aria-current={filter === f.value ? "page" : undefined} className={cn("rounded-md px-3 py-1 text-sm", filter === f.value ? "bg-surface font-medium shadow-sm" : "text-fg-muted hover:text-fg")}>
                {f.label}
              </Link>
            ))}
          </nav>
          <form method="get" className="flex flex-1 gap-2" role="search">
            {filter !== "all" ? <input type="hidden" name="filter" value={filter} /> : null}
            <Input name="q" defaultValue={sp.q} placeholder="Search product name or exact SKU" className="min-w-48 flex-1" aria-label="Search inventory" />
            <Button type="submit" variant="secondary">
              Search
            </Button>
          </form>
        </div>
        <InventoryTable
          storeId={storeId}
          canEdit={ctx.permissions.has("inventory.edit")}
          rows={res.items.map((v) => ({ id: String(v._id), productId: String(v.productId), name: v.product.name, image: v.product.images?.[0]?.url ?? null, title: v.title, sku: v.sku ?? "", onHand: v.onHand, reserved: v.reserved, available: v.available, low: v.lowStockThreshold }))}
        />
      </Card>
      <Pagination page={res.page} pages={Math.max(1, Math.ceil(res.total / 50))} hrefFor={(p) => withQuery(base, { ...sp, page: p })} />
    </>
  );
}
