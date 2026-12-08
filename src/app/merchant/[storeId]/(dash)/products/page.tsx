import type { Metadata } from "next";
import Link from "next/link";
import { Download, Package, Plus } from "lucide-react";
import { listProducts } from "@/server/services/product.service";
import { listCategories } from "@/server/services/catalog.service";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { PageHeader, Pagination, EmptyState } from "@/components/ui/misc";
import { ProductTable } from "@/components/merchant/product-table";
import { CsvImport } from "@/components/merchant/csv-import";
import { pageCtx, parsePage, withQuery } from "../../../_lib";

export const metadata: Metadata = { title: "Products" };

type SP = { q?: string; status?: string; category?: string; sort?: string; stock?: string; page?: string };

export default async function ProductsPage({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<SP> }) {
  const [{ storeId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx(storeId, "products.view", "/products");
  const page = parsePage(sp.page);
  const [res, cats] = await Promise.all([
    listProducts(ctx, { q: sp.q?.slice(0, 80), status: sp.status, categoryId: sp.category, sort: sp.sort, stock: sp.stock === "out" ? "out" : undefined, page }),
    listCategories(ctx),
  ]);
  const base = `/merchant/${storeId}/products`;
  const canEdit = ctx.permissions.has("products.edit");
  const filtered = Boolean(sp.q || sp.status || sp.category || sp.stock);
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  return (
    <>
      <PageHeader
        title="Products"
        description={`${res.total} product${res.total === 1 ? "" : "s"}${filtered ? " match your filters" : ""}`}
        actions={
          <>
            {ctx.permissions.has("exports") ? (
              <Button asChild variant="outline">
                <a href={`/api/merchant/${storeId}/export/products`}>
                  <Download /> Export
                </a>
              </Button>
            ) : null}
            {canEdit ? <CsvImport storeId={storeId} /> : null}
            {canEdit ? (
              <Button asChild>
                <Link href={`${base}/new`}>
                  <Plus /> Add product
                </Link>
              </Button>
            ) : null}
          </>
        }
      />
      <Card>
        <form method="get" className="flex flex-wrap gap-2 border-b border-border p-3" role="search">
          <Input name="q" defaultValue={sp.q} placeholder="Search name, tag or brand" className="min-w-48 flex-1" aria-label="Search products" />
          <Select name="status" defaultValue={sp.status ?? ""} className="w-auto" aria-label="Status">
            <option value="">All (not archived)</option>
            <option value="ACTIVE">Active</option>
            <option value="DRAFT">Draft</option>
            <option value="ARCHIVED">Archived</option>
          </Select>
          <Select name="category" defaultValue={sp.category ?? ""} className="w-auto" aria-label="Category">
            <option value="">All categories</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select name="sort" defaultValue={sp.sort ?? "newest"} className="w-auto" aria-label="Sort">
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="name">Name A–Z</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="stock">Stock: lowest first</option>
          </Select>
          <Button type="submit" variant="secondary">
            Filter
          </Button>
          {filtered ? (
            <Button asChild variant="ghost">
              <Link href={base}>Clear</Link>
            </Button>
          ) : null}
        </form>
        {res.items.length ? (
          <ProductTable
            storeId={storeId}
            canEdit={canEdit}
            rows={res.items.map((p) => ({
              id: String(p._id),
              name: p.name,
              image: p.images?.[0]?.url ?? null,
              status: p.status,
              priceMin: p.priceMin ?? 0,
              priceMax: p.priceMax ?? 0,
              stock: p.totalAvailable ?? 0,
              variants: p.variantCount ?? 1,
              category: p.categoryId ? catName.get(String(p.categoryId)) ?? "" : "",
            }))}
          />
        ) : (
          <EmptyState
            icon={<Package />}
            title={filtered ? "No products match" : "Add your first product"}
            description={filtered ? "Try a different search or clear the filters." : "Products you add appear here. You can save them as drafts until they're ready."}
            action={
              !filtered && canEdit ? (
                <Button asChild>
                  <Link href={`${base}/new`}>
                    <Plus /> Add product
                  </Link>
                </Button>
              ) : undefined
            }
          />
        )}
      </Card>
      <Pagination page={res.page} pages={res.pages} hrefFor={(p) => withQuery(base, { ...sp, page: p })} />
    </>
  );
}
