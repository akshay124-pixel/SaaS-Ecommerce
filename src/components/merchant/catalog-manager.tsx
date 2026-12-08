"use client";

import { useEffect, useState } from "react";
import { Layers, Pencil, Plus, Search, Tags, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SwitchField } from "@/components/ui/menu";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { EmptyState, Table } from "@/components/ui/misc";
import { useAction } from "@/lib/ui/use-action";
import { formatMoney } from "@/lib/money";
import { saveCategoryAction, deleteCategoryAction, saveCollectionAction, deleteCollectionAction, setCollectionProductsAction, searchProductsAction, collectionMembersAction } from "@/server/actions/merchant/catalog";
import { ImageField, type PickedImage } from "./media-picker";

type Seo = { title: string; description: string };

/* ───────────────────────── Categories ───────────────────────── */

export type CategoryRow = { id: string; name: string; slug: string; parentId: string | null; description: string; image: PickedImage | null; sortOrder: number; active: boolean; seo: Seo; productCount: number };

const emptyCategory = (): Omit<CategoryRow, "id" | "productCount"> => ({ name: "", slug: "", parentId: null, description: "", image: null, sortOrder: 0, active: true, seo: { title: "", description: "" } });

export function CategoryManager({ storeId, rows, canEdit }: { storeId: string; rows: CategoryRow[]; canEdit: boolean }) {
  const [editing, setEditing] = useState<{ id: string | null; v: ReturnType<typeof emptyCategory> } | null>(null);
  const save = useAction(saveCategoryAction, { silent: true, success: "Category saved", onSuccess: () => setEditing(null) });
  const del = useAction(deleteCategoryAction, { success: "Category deleted" });
  const top = rows.filter((r) => !r.parentId);
  const ordered = top.flatMap((t) => [{ ...t, depth: 0 }, ...rows.filter((r) => r.parentId === t.id).map((r) => ({ ...r, depth: 1 }))]);
  const orphans = rows.filter((r) => r.parentId && !rows.some((t) => t.id === r.parentId)).map((r) => ({ ...r, depth: 0 }));
  const list = [...ordered, ...orphans];
  const f = save.fieldErrors;

  return (
    <>
      <div className="mb-4 flex justify-end">
        {canEdit ? (
          <Button onClick={() => setEditing({ id: null, v: emptyCategory() })}>
            <Plus /> Add category
          </Button>
        ) : null}
      </div>
      <Card>
        {list.length ? (
          <Table>
            <thead>
              <tr>
                <th>Category</th>
                <th>Products</th>
                <th>Status</th>
                {canEdit ? <th className="w-24 text-right">Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className={c.depth ? "flex items-center gap-2 pl-6" : "flex items-center gap-2"}>
                      {c.depth ? <span className="text-fg-subtle">└</span> : null}
                      <span className="font-medium">{c.name}</span>
                      <span className="text-xs text-fg-subtle">/{c.slug}</span>
                    </span>
                  </td>
                  <td className="tabular-nums">{c.productCount}</td>
                  <td>{c.active ? <Badge tone="success">Visible</Badge> : <Badge>Hidden</Badge>}</td>
                  {canEdit ? (
                    <td className="text-right whitespace-nowrap">
                      <Button variant="ghost" size="icon" aria-label={`Edit ${c.name}`} onClick={() => setEditing({ id: c.id, v: { name: c.name, slug: c.slug, parentId: c.parentId, description: c.description, image: c.image, sortOrder: c.sortOrder, active: c.active, seo: c.seo } })}>
                        <Pencil />
                      </Button>
                      <ConfirmDialog
                        title={`Delete “${c.name}”?`}
                        description="Products in this category become uncategorised and any subcategories move to the top level. Products are not deleted."
                        confirmLabel="Delete"
                        onConfirm={async () => (await del.run(storeId, c.id)).ok}
                        trigger={
                          <Button variant="ghost" size="icon" aria-label={`Delete ${c.name}`}>
                            <Trash2 />
                          </Button>
                        }
                      />
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon={<Tags />} title="No categories yet" description="Categories organise your shop and appear in menus and filters, e.g. Dresses, Kurtas, Accessories." />
        )}
      </Card>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing ? (
          <DialogContent title={editing.id ? "Edit category" : "Add category"}>
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                await save.run(storeId, editing.id, editing.v);
              }}
            >
              {save.error && !Object.keys(f).length ? <Alert tone="danger">{save.error}</Alert> : null}
              <Field label="Name" htmlFor="c-name" error={f.name} required>
                <Input id="c-name" autoFocus maxLength={80} value={editing.v.name} onChange={(e) => setEditing({ ...editing, v: { ...editing.v, name: e.target.value } })} />
              </Field>
              <Field label="Parent category" htmlFor="c-parent" error={f.parentId} hint="Optional. Subcategories can be one level deep.">
                <Select id="c-parent" value={editing.v.parentId ?? ""} onChange={(e) => setEditing({ ...editing, v: { ...editing.v, parentId: e.target.value || null } })}>
                  <option value="">None (top level)</option>
                  {top
                    .filter((t) => t.id !== editing.id)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label="Description" htmlFor="c-desc" error={f.description}>
                <Textarea id="c-desc" maxLength={1000} value={editing.v.description} onChange={(e) => setEditing({ ...editing, v: { ...editing.v, description: e.target.value } })} />
              </Field>
              <ImageField storeId={storeId} folder="collections" label="Image" value={editing.v.image} onChange={(image) => setEditing({ ...editing, v: { ...editing.v, image } })} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="URL handle" htmlFor="c-slug" error={f.slug} hint="Blank = from name">
                  <Input id="c-slug" maxLength={80} value={editing.v.slug} onChange={(e) => setEditing({ ...editing, v: { ...editing.v, slug: e.target.value.toLowerCase() } })} />
                </Field>
                <Field label="Sort order" htmlFor="c-sort" hint="Lower comes first">
                  <Input id="c-sort" inputMode="numeric" value={String(editing.v.sortOrder)} onChange={(e) => setEditing({ ...editing, v: { ...editing.v, sortOrder: Math.max(0, Math.min(10000, Number.parseInt(e.target.value || "0", 10) || 0)) } })} />
                </Field>
              </div>
              <SwitchField label="Visible in store" checked={editing.v.active} onCheckedChange={(active) => setEditing({ ...editing, v: { ...editing.v, active } })} />
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={save.pending}>
                  Save
                </Button>
              </div>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}

/* ───────────────────────── Collections ───────────────────────── */

type Rule = { field: "tag" | "vendor" | "category" | "price_below" | "price_above"; value: string };
export type CollectionRow = { id: string; name: string; slug: string; description: string; image: PickedImage | null; type: "MANUAL" | "AUTOMATED"; rules: Rule[]; featured: boolean; active: boolean; sortOrder: number; seo: Seo; productCount: number };
const emptyCollection = (): Omit<CollectionRow, "id" | "productCount"> => ({ name: "", slug: "", description: "", image: null, type: "MANUAL", rules: [], featured: false, active: true, sortOrder: 0, seo: { title: "", description: "" } });

const RULE_LABEL: Record<Rule["field"], string> = { tag: "Tag is", vendor: "Brand is", category: "Category is", price_below: "Price below (₹)", price_above: "Price above (₹)" };

export function CollectionManager({ storeId, rows, categories, canEdit }: { storeId: string; rows: CollectionRow[]; categories: { id: string; name: string }[]; canEdit: boolean }) {
  const [editing, setEditing] = useState<{ id: string | null; v: ReturnType<typeof emptyCollection> } | null>(null);
  const [members, setMembers] = useState<{ id: string; name: string } | null>(null);
  const save = useAction(saveCollectionAction, { silent: true, success: "Collection saved", onSuccess: () => setEditing(null) });
  const del = useAction(deleteCollectionAction, { success: "Collection deleted" });
  const f = save.fieldErrors;
  const setV = (patch: Partial<ReturnType<typeof emptyCollection>>) => editing && setEditing({ ...editing, v: { ...editing.v, ...patch } });

  return (
    <>
      <div className="mb-4 flex justify-end">
        {canEdit ? (
          <Button onClick={() => setEditing({ id: null, v: emptyCollection() })}>
            <Plus /> Add collection
          </Button>
        ) : null}
      </div>
      <Card>
        {rows.length ? (
          <Table>
            <thead>
              <tr>
                <th>Collection</th>
                <th>Type</th>
                <th>Products</th>
                <th>Status</th>
                {canEdit ? <th className="w-36 text-right">Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="font-medium">{c.name}</span>
                    {c.featured ? <Badge tone="brand" className="ml-2">Featured</Badge> : null}
                    <span className="block text-xs text-fg-subtle">/collections/{c.slug}</span>
                  </td>
                  <td>{c.type === "MANUAL" ? "Manual" : `Automated (${c.rules.length} rule${c.rules.length === 1 ? "" : "s"})`}</td>
                  <td className="tabular-nums">{c.type === "MANUAL" ? c.productCount : "By rules"}</td>
                  <td>{c.active ? <Badge tone="success">Visible</Badge> : <Badge>Hidden</Badge>}</td>
                  {canEdit ? (
                    <td className="text-right whitespace-nowrap">
                      {c.type === "MANUAL" ? (
                        <Button variant="ghost" size="sm" onClick={() => setMembers({ id: c.id, name: c.name })}>
                          Products
                        </Button>
                      ) : null}
                      <Button variant="ghost" size="icon" aria-label={`Edit ${c.name}`} onClick={() => setEditing({ id: c.id, v: { name: c.name, slug: c.slug, description: c.description, image: c.image, type: c.type, rules: c.rules, featured: c.featured, active: c.active, sortOrder: c.sortOrder, seo: c.seo } })}>
                        <Pencil />
                      </Button>
                      <ConfirmDialog
                        title={`Delete “${c.name}”?`}
                        description="Products are only removed from the collection, never deleted."
                        confirmLabel="Delete"
                        onConfirm={async () => (await del.run(storeId, c.id)).ok}
                        trigger={
                          <Button variant="ghost" size="icon" aria-label={`Delete ${c.name}`}>
                            <Trash2 />
                          </Button>
                        }
                      />
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon={<Layers />} title="No collections yet" description="Group products for campaigns and homepage sections, e.g. New arrivals, Festive edit or Under ₹999." />
        )}
      </Card>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing ? (
          <DialogContent title={editing.id ? "Edit collection" : "Add collection"}>
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                await save.run(storeId, editing.id, editing.v);
              }}
            >
              {save.error && !Object.keys(f).length ? <Alert tone="danger">{save.error}</Alert> : null}
              <Field label="Name" htmlFor="col-name" error={f.name} required>
                <Input id="col-name" autoFocus maxLength={80} value={editing.v.name} onChange={(e) => setV({ name: e.target.value })} />
              </Field>
              <Field label="Description" htmlFor="col-desc">
                <Textarea id="col-desc" maxLength={2000} value={editing.v.description} onChange={(e) => setV({ description: e.target.value })} />
              </Field>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">How are products added?</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(["MANUAL", "AUTOMATED"] as const).map((t) => (
                    <label key={t} className="flex cursor-pointer gap-2 rounded-lg border border-border p-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft/40">
                      <input type="radio" name="col-type" className="mt-0.5 accent-[var(--brand)]" checked={editing.v.type === t} onChange={() => setV({ type: t, rules: t === "AUTOMATED" && !editing.v.rules.length ? [{ field: "tag", value: "" }] : editing.v.rules })} />
                      <span>
                        <span className="block font-medium">{t === "MANUAL" ? "Manually" : "Automatically"}</span>
                        <span className="text-fg-muted">{t === "MANUAL" ? "Pick products one by one" : "Products matching all rules"}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {editing.v.type === "AUTOMATED" ? (
                <div className="space-y-2">
                  {editing.v.rules.map((r, i) => (
                    <div key={i} className="flex gap-2">
                      <Select aria-label="Rule field" className="w-44" value={r.field} onChange={(e) => setV({ rules: editing.v.rules.map((x, j) => (j === i ? { field: e.target.value as Rule["field"], value: "" } : x)) })}>
                        {Object.entries(RULE_LABEL).map(([k, l]) => (
                          <option key={k} value={k}>
                            {l}
                          </option>
                        ))}
                      </Select>
                      {r.field === "category" ? (
                        <Select aria-label="Category" value={r.value} onChange={(e) => setV({ rules: editing.v.rules.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })}>
                          <option value="">Choose…</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </Select>
                      ) : (
                        <Input aria-label="Rule value" inputMode={r.field.startsWith("price") ? "numeric" : undefined} maxLength={80} value={r.value} onChange={(e) => setV({ rules: editing.v.rules.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} />
                      )}
                      <Button type="button" variant="ghost" size="icon" aria-label="Remove rule" onClick={() => setV({ rules: editing.v.rules.filter((_, j) => j !== i) })}>
                        <X />
                      </Button>
                    </div>
                  ))}
                  {f.rules ? <p className="text-sm text-danger">{f.rules}</p> : null}
                  {editing.v.rules.length < 5 ? (
                    <Button type="button" variant="outline" size="sm" onClick={() => setV({ rules: [...editing.v.rules, { field: "tag", value: "" }] })}>
                      <Plus /> Add rule
                    </Button>
                  ) : null}
                </div>
              ) : null}
              <ImageField storeId={storeId} folder="collections" label="Image" value={editing.v.image} onChange={(image) => setV({ image })} />
              <Field label="URL handle" htmlFor="col-slug" error={f.slug} hint="Blank = from name">
                <Input id="col-slug" maxLength={80} value={editing.v.slug} onChange={(e) => setV({ slug: e.target.value.toLowerCase() })} />
              </Field>
              <SwitchField label="Visible in store" checked={editing.v.active} onCheckedChange={(active) => setV({ active })} />
              <SwitchField label="Featured" description="Highlighted in collection lists" checked={editing.v.featured} onCheckedChange={(featured) => setV({ featured })} />
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={save.pending}>
                  Save
                </Button>
              </div>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>

      {members ? <CollectionProducts storeId={storeId} collection={members} onClose={() => setMembers(null)} /> : null}
    </>
  );
}

type Lite = { id: string; name: string; image: string | null; price: number; status: string };

/** Pick the products of a manual collection. */
function CollectionProducts({ storeId, collection, onClose }: { storeId: string; collection: { id: string; name: string }; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Lite[]>([]);
  const [chosen, setChosen] = useState<Lite[] | null>(null);
  const save = useAction(setCollectionProductsAction, { success: "Collection products updated", onSuccess: onClose });

  useEffect(() => {
    let live = true;
    void collectionMembersAction(storeId, collection.id).then((res) => {
      if (live && res.ok) setChosen(res.data);
    });
    return () => {
      live = false;
    };
  }, [storeId, collection.id]);

  useEffect(() => {
    const t = setTimeout(async () => {
      const res = await searchProductsAction(storeId, q);
      if (res.ok) setResults(res.data);
    }, 250);
    return () => clearTimeout(t);
  }, [q, storeId]);

  const isIn = (id: string) => chosen?.some((c) => c.id === id) ?? false;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Products in “${collection.name}”`} description="Select the products to include. Only active products are shown to customers." wide>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
              <Input className="pl-8" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
            </div>
            <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border">
              {results.map((p) => (
                <li key={p.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-surface-2/60">
                    <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={isIn(p.id)} disabled={!chosen} onChange={(e) => setChosen((c) => (e.target.checked ? [...(c ?? []), p] : (c ?? []).filter((x) => x.id !== p.id)))} />
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    <span className="text-xs text-fg-muted">{formatMoney(p.price)}</span>
                  </label>
                </li>
              ))}
              {!results.length ? <li className="px-3 py-6 text-center text-sm text-fg-muted">No products found</li> : null}
            </ul>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">{chosen ? `${chosen.length} selected` : "Loading…"}</p>
            <ul className="max-h-[22rem] space-y-1 overflow-y-auto">
              {(chosen ?? []).map((p) => (
                <li key={p.id} className="flex items-center gap-2 rounded-md bg-surface-2/60 px-3 py-1.5 text-sm">
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  {p.status !== "ACTIVE" ? <Badge>{p.status.toLowerCase()}</Badge> : null}
                  <button type="button" aria-label={`Remove ${p.name}`} onClick={() => setChosen((c) => (c ?? []).filter((x) => x.id !== p.id))} className="text-fg-subtle hover:text-fg">
                    <X className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!chosen} loading={save.pending} onClick={() => chosen && save.run(storeId, collection.id, chosen.map((c) => c.id))}>
            Save
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
