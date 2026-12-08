"use client";

import Link from "next/link";
import { useState } from "react";
import { Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { useAction } from "@/lib/ui/use-action";
import { bulkProductStatusAction } from "@/server/actions/merchant/catalog";
import { ProductStatusBadge } from "./status";

type Row = { id: string; name: string; image: string | null; status: string; priceMin: number; priceMax: number; stock: number; variants: number; category: string };

export function ProductTable({ storeId, rows, canEdit }: { storeId: string; rows: Row[]; canEdit: boolean }) {
  const [selected, setSelected] = useState<string[]>([]);
  const bulk = useAction(bulkProductStatusAction, { success: (d) => `${d.updated} product(s) updated`, onSuccess: () => setSelected([]) });
  const all = rows.length > 0 && selected.length === rows.length;
  return (
    <>
      {canEdit && selected.length ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-brand-soft/50 px-4 py-2 text-sm">
          <span className="font-medium">{selected.length} selected</span>
          <Button size="sm" variant="outline" loading={bulk.pending} onClick={() => bulk.run(storeId, selected, "ACTIVE")}>
            Set active
          </Button>
          <Button size="sm" variant="outline" loading={bulk.pending} onClick={() => bulk.run(storeId, selected, "DRAFT")}>
            Set draft
          </Button>
          <Button size="sm" variant="outline" loading={bulk.pending} onClick={() => bulk.run(storeId, selected, "ARCHIVED")}>
            Archive
          </Button>
        </div>
      ) : null}
      <Table>
        <thead>
          <tr>
            {canEdit ? (
              <th className="w-10">
                <input type="checkbox" aria-label="Select all products" checked={all} onChange={(e) => setSelected(e.target.checked ? rows.map((r) => r.id) : [])} className="size-4 accent-[var(--brand)]" />
              </th>
            ) : null}
            <th>Product</th>
            <th>Status</th>
            <th>Stock</th>
            <th>Category</th>
            <th className="text-right">Price</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              {canEdit ? (
                <td>
                  <input type="checkbox" aria-label={`Select ${r.name}`} checked={selected.includes(r.id)} onChange={(e) => setSelected((s) => (e.target.checked ? [...s, r.id] : s.filter((x) => x !== r.id)))} className="size-4 accent-[var(--brand)]" />
                </td>
              ) : null}
              <td>
                <Link href={`/merchant/${storeId}/products/${r.id}`} className="flex items-center gap-3 font-medium hover:text-brand">
                  <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-surface-2 text-fg-subtle">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {r.image ? <img src={r.image} alt="" className="size-full object-cover" /> : <Package className="size-4" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate">{r.name}</span>
                    {r.variants > 1 ? <span className="block text-xs font-normal text-fg-muted">{r.variants} variants</span> : null}
                  </span>
                </Link>
              </td>
              <td>
                <ProductStatusBadge status={r.status} />
              </td>
              <td className={r.stock <= 0 ? "text-danger" : ""}>{r.stock <= 0 ? "Out of stock" : `${r.stock} available`}</td>
              <td className="text-fg-muted">{r.category || "—"}</td>
              <td className="text-right tabular-nums">{r.priceMin === r.priceMax ? formatMoney(r.priceMin) : `${formatMoney(r.priceMin)} – ${formatMoney(r.priceMax)}`}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}
