"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Copy, ImagePlus, MoreHorizontal, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea, Checkbox } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { useAction } from "@/lib/ui/use-action";
import { cn } from "@/lib/ui/cn";
import { parseMajor, toMajorString } from "@/lib/money";
import { generateCombinations, normalizeOptions, optionKey, variantTitle, MAX_VARIANTS } from "@/features/products/variants";
import { saveProductAction, deleteProductAction, duplicateProductAction } from "@/server/actions/merchant/catalog";
import { MediaPicker, type PickedImage } from "./media-picker";
import { RichTextEditor } from "./rich-text";

export type EditorVariant = { optionValues: string[]; price: number; mrp: number; costPrice: number; sku: string; onHand: number; reserved: number; lowStockThreshold: number; weightGrams: number; image: string | null; active: boolean };
export type EditorProduct = {
  id: string | null;
  name: string;
  slug: string;
  description: string;
  shortDescription: string;
  categoryId: string | null;
  collectionIds: string[];
  vendor: string;
  tags: string[];
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  images: PickedImage[];
  options: { name: string; values: string[] }[];
  attributes: { name: string; value: string }[];
  taxRateBp: number;
  weightGrams: number;
  seo: { title: string; description: string };
  variants: EditorVariant[];
};

type Row = { key: string; optionValues: string[]; price: string; mrp: string; costPrice: string; sku: string; stock: string; lowStock: string; image: string | null; active: boolean; existing: boolean; onHand: number; reserved: number };

const LABELS: Record<string, string> = { price: "Price", mrp: "MRP", costPrice: "Cost", sku: "SKU", stock: "Stock", lowStock: "Low stock alert" };

const money = (m: number) => (m ? toMajorString(m).replace(/\.00$/, "") : "");

function rowFrom(v: EditorVariant, existing: boolean): Row {
  return { key: optionKey(v.optionValues), optionValues: v.optionValues, price: money(v.price), mrp: money(v.mrp), costPrice: money(v.costPrice), sku: v.sku, stock: existing ? String(v.onHand) : "0", lowStock: String(v.lowStockThreshold), image: v.image, active: v.active, existing, onHand: v.onHand, reserved: v.reserved };
}

/** Re-derives the variant rows from the options, keeping values already entered. */
function syncRows(options: { name: string; values: string[] }[], rows: Row[]): Row[] {
  const opts = normalizeOptions(options);
  let combos: string[][];
  try {
    combos = generateCombinations(opts);
  } catch {
    return rows;
  }
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const template = rows[0];
  return combos.map((c) => {
    const k = optionKey(c);
    const hit = byKey.get(k);
    if (hit) return { ...hit, optionValues: c };
    return { key: k, optionValues: c, price: template?.price ?? "", mrp: template?.mrp ?? "", costPrice: template?.costPrice ?? "", sku: "", stock: "0", lowStock: template?.lowStock ?? "5", image: null, active: true, existing: false, onHand: 0, reserved: 0 };
  });
}

function ValuesInput({ values, onChange, id }: { values: string[]; onChange: (v: string[]) => void; id: string }) {
  const [draft, setDraft] = useState("");
  const add = (raw: string) => {
    const parts = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    const next = [...values];
    for (const p of parts) if (!next.some((x) => x.toLowerCase() === p.toLowerCase()) && next.length < 20) next.push(p.slice(0, 40));
    onChange(next);
    setDraft("");
  };
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-2 py-1.5 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
      {values.map((v) => (
        <span key={v} className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2 py-0.5 text-sm">
          {v}
          <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`Remove ${v}`} className="text-fg-subtle hover:text-fg">
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        id={id}
        className="min-w-24 flex-1 bg-transparent text-sm outline-none"
        placeholder={values.length ? "Add value" : "e.g. S, M, L"}
        value={draft}
        onChange={(e) => (e.target.value.includes(",") ? add(e.target.value) : setDraft(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(draft);
          } else if (e.key === "Backspace" && !draft && values.length) onChange(values.slice(0, -1));
        }}
        onBlur={() => add(draft)}
      />
    </div>
  );
}

export function ProductEditor({ storeId, initial, categories, collections, canEditStock }: { storeId: string; initial: EditorProduct; categories: { id: string; name: string; parentId: string | null }[]; collections: { id: string; name: string }[]; canEditStock: boolean }) {
  const router = useRouter();
  const base = `/merchant/${storeId}`;
  const isNew = !initial.id;
  const [p, setP] = useState(() => ({ ...initial, tagsText: initial.tags.join(", ") }));
  const [rows, setRows] = useState<Row[]>(() => (initial.variants.length ? initial.variants.map((v) => rowFrom(v, !isNew)) : syncRows(initial.options, [])));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const save = useAction(saveProductAction, { silent: true });
  const remove = useAction(deleteProductAction, { success: (d) => (d.archived ? "Product archived (it has past orders)" : "Product deleted") });
  const duplicate = useAction(duplicateProductAction, { success: "Product duplicated" });

  const set = <K extends keyof typeof p>(k: K, v: (typeof p)[K]) => {
    setP((s) => ({ ...s, [k]: v }));
    setDirty(true);
  };
  const setOptions = (options: { name: string; values: string[] }[]) => {
    set("options", options);
    setRows((r) => syncRows(options, r));
  };
  const setRow = (i: number, patch: Partial<Row>) => {
    setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    setDirty(true);
  };
  const combos = useMemo(() => normalizeOptions(p.options).reduce((n, o) => n * o.values.length, 1), [p.options]);
  const hasOptions = normalizeOptions(p.options).length > 0;
  const sortedCats = useMemo(() => {
    const top = categories.filter((c) => !c.parentId);
    return top.flatMap((t) => [{ ...t, depth: 0 }, ...categories.filter((c) => c.parentId === t.id).map((c) => ({ ...c, depth: 1 }))]);
  }, [categories]);

  const submit = async (statusOverride?: "DRAFT" | "ACTIVE") => {
    const errs: Record<string, string> = {};
    const amount = (v: string, key: string, required: boolean) => {
      if (!v.trim()) {
        if (required) errs[key] = "Required";
        return 0;
      }
      try {
        return parseMajor(v);
      } catch {
        errs[key] = "Enter an amount like 499 or 499.50";
        return 0;
      }
    };
    const int = (v: string, key: string) => {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0) errs[key] = "Whole number ≥ 0";
      return Number.isInteger(n) && n >= 0 ? n : 0;
    };
    const variants = rows.map((r, i) => ({
      optionValues: r.optionValues,
      sku: r.sku.trim(),
      barcode: "",
      price: amount(r.price, `variants.${i}.price`, r.active),
      mrp: amount(r.mrp, `variants.${i}.mrp`, false),
      costPrice: amount(r.costPrice, `variants.${i}.costPrice`, false),
      weightGrams: 0,
      initialStock: r.existing ? 0 : int(r.stock, `variants.${i}.stock`),
      lowStockThreshold: int(r.lowStock, `variants.${i}.lowStock`),
      image: r.image,
      active: r.active,
    }));
    if (!p.name.trim()) errs.name = "Enter a product name";
    if (combos > MAX_VARIANTS) errs.options = `Too many combinations (${combos}). The limit is ${MAX_VARIANTS}.`;
    if (Object.keys(errs).length) {
      setErrors(errs);
      toast.error("Please fix the highlighted fields");
      return;
    }
    const status = statusOverride ?? p.status;
    const res = await save.run(storeId, initial.id, {
      name: p.name,
      slug: p.slug,
      description: p.description,
      shortDescription: p.shortDescription,
      categoryId: p.categoryId || null,
      collectionIds: p.collectionIds,
      vendor: p.vendor,
      tags: p.tagsText.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
      status,
      images: p.images.map((i) => ({ url: i.url, assetId: i.assetId, alt: i.alt })),
      options: normalizeOptions(p.options),
      attributes: p.attributes.filter((a) => a.name.trim() && a.value.trim()),
      taxRateBp: p.taxRateBp,
      weightGrams: p.weightGrams,
      dimensionsCm: null,
      seo: p.seo,
      variants,
    });
    if (res.ok) {
      setErrors({});
      setP((s) => ({ ...s, status }));
      setDirty(false);
      toast.success(isNew ? "Product created" : "Product saved");
      if (isNew) router.replace(`${base}/products/${res.data.id}`);
    } else {
      setErrors(res.error.fields ?? {});
      toast.error(res.error.message);
    }
  };

  const moveImage = (i: number, dir: -1 | 1) => {
    const next = [...p.images];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    set("images", next);
  };

  return (
    <div className="pb-24">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <Link href={`${base}/products`} className="mb-1 inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
            <ArrowLeft className="size-4" /> Products
          </Link>
          <h1 className="truncate font-display text-2xl font-semibold tracking-tight">{isNew ? "Add product" : p.name || "Untitled product"}</h1>
        </div>
        {!isNew ? (
          <div className="flex items-center gap-2">
            <Badge tone={p.status === "ACTIVE" ? "success" : p.status === "DRAFT" ? "neutral" : "warning"}>{p.status.toLowerCase()}</Badge>
            <Menu>
              <MenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="More actions">
                  <MoreHorizontal />
                </Button>
              </MenuTrigger>
              <MenuContent>
                <MenuItem onSelect={async () => {
                  const r = await duplicate.run(storeId, initial.id!);
                  if (r.ok) router.push(`${base}/products/${r.data.id}`);
                }}>
                  <Copy /> Duplicate
                </MenuItem>
              </MenuContent>
            </Menu>
            <ConfirmDialog
              title="Delete this product?"
              description="If it appears in any past orders it will be archived instead, so your order history stays intact."
              confirmLabel="Delete"
              onConfirm={async () => {
                const r = await remove.run(storeId, initial.id!);
                if (r.ok) router.replace(`${base}/products`);
                return r.ok;
              }}
              trigger={
                <Button variant="danger-outline" size="icon" aria-label="Delete product">
                  <Trash2 />
                </Button>
              }
            />
          </div>
        ) : null}
      </div>

      {save.error && Object.keys(errors).length === 0 ? <Alert tone="danger" className="mb-4">{save.error}</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardBody className="space-y-4">
              <Field label="Name" htmlFor="p-name" error={errors.name} required>
                <Input id="p-name" value={p.name} maxLength={160} onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name} />
              </Field>
              <Field label="Short description" htmlFor="p-short" hint="Shown under the price. One or two sentences." error={errors.shortDescription}>
                <Textarea id="p-short" className="min-h-16" maxLength={300} value={p.shortDescription} onChange={(e) => set("shortDescription", e.target.value)} />
              </Field>
              <Field label="Description" htmlFor="p-desc" error={errors.description}>
                <RichTextEditor id="p-desc" ariaLabel="Description" value={p.description} onChange={(v) => set("description", v)} placeholder="Materials, sizing, care instructions…" />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Images" description="The first image is the main one. Up to 15 images." action={<Button variant="outline" size="sm" onClick={() => setPickerOpen(true)} disabled={p.images.length >= 15}><ImagePlus /> Add images</Button>} />
            <CardBody>
              {p.images.length ? (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {p.images.map((img, i) => (
                    <li key={`${img.url}-${i}`} className="space-y-1.5">
                      <div className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-surface-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img.url} alt={img.alt} className="size-full object-cover" />
                        {i === 0 ? <Badge tone="brand" className="absolute top-1.5 left-1.5">Main</Badge> : null}
                        <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                          <div className="flex gap-1">
                            <button type="button" className="grid size-7 place-items-center rounded-md bg-surface/90 shadow disabled:opacity-40" onClick={() => moveImage(i, -1)} disabled={i === 0} aria-label="Move left">
                              <ArrowLeft className="size-3.5" />
                            </button>
                            <button type="button" className="grid size-7 place-items-center rounded-md bg-surface/90 shadow disabled:opacity-40" onClick={() => moveImage(i, 1)} disabled={i === p.images.length - 1} aria-label="Move right">
                              <ArrowRight className="size-3.5" />
                            </button>
                          </div>
                          <button type="button" className="grid size-7 place-items-center rounded-md bg-surface/90 text-danger shadow" onClick={() => set("images", p.images.filter((_, j) => j !== i))} aria-label="Remove image">
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                      <Input className="h-8 text-xs" placeholder="Alt text" aria-label={`Alt text for image ${i + 1}`} maxLength={200} value={img.alt} onChange={(e) => set("images", p.images.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))} />
                    </li>
                  ))}
                </ul>
              ) : (
                <button type="button" onClick={() => setPickerOpen(true)} className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-border-strong py-10 text-sm text-fg-muted hover:border-brand hover:text-fg">
                  <ImagePlus className="size-6" /> Add product images
                </button>
              )}
            </CardBody>
          </Card>
          <MediaPicker storeId={storeId} folder="products" multiple open={pickerOpen} onOpenChange={setPickerOpen} onPick={(imgs) => set("images", [...p.images, ...imgs].slice(0, 15))} />

          <Card>
            <CardHeader title="Options" description="Add options like size or colour to sell variants. Leave empty for a single item." />
            <CardBody className="space-y-4">
              {p.options.map((o, i) => (
                <div key={i} className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[180px_1fr_auto]">
                  <Field label="Option name" htmlFor={`opt-${i}`}>
                    <Input id={`opt-${i}`} value={o.name} maxLength={40} placeholder="Size" onChange={(e) => setOptions(p.options.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  </Field>
                  <Field label="Values" htmlFor={`optv-${i}`} hint="Press Enter or comma to add">
                    <ValuesInput id={`optv-${i}`} values={o.values} onChange={(values) => setOptions(p.options.map((x, j) => (j === i ? { ...x, values } : x)))} />
                  </Field>
                  <Button variant="ghost" size="icon" className="self-center sm:mt-5" onClick={() => setOptions(p.options.filter((_, j) => j !== i))} aria-label={`Remove option ${o.name || i + 1}`}>
                    <Trash2 />
                  </Button>
                </div>
              ))}
              {errors.options ? <p className="text-sm text-danger" role="alert">{errors.options}</p> : null}
              {p.options.length < 3 ? (
                <Button variant="outline" size="sm" onClick={() => setOptions([...p.options, { name: p.options.length === 0 ? "Size" : p.options.length === 1 ? "Color" : "", values: [] }])}>
                  <Plus /> Add option
                </Button>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={hasOptions ? `Variants (${rows.length})` : "Pricing & stock"} description={hasOptions ? "Each combination is a variant with its own price, SKU and stock." : "Prices include tax. MRP is optional and shown struck through."} />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="bg-surface-2/60 text-left text-xs text-fg-muted">
                    {hasOptions ? <th className="px-4 py-2.5 font-medium">Variant</th> : null}
                    <th className="px-2 py-2.5 font-medium">Price (₹)</th>
                    <th className="px-2 py-2.5 font-medium">MRP (₹)</th>
                    <th className="px-2 py-2.5 font-medium">Cost (₹)</th>
                    <th className="px-2 py-2.5 font-medium">SKU</th>
                    <th className="px-2 py-2.5 font-medium">{isNew ? "Stock" : "On hand"}</th>
                    <th className="px-2 py-2.5 font-medium">Low at</th>
                    {hasOptions ? <th className="px-4 py-2.5 font-medium">Sell</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const e = (k: string) => errors[`variants.${i}.${k}`];
                    const cell = (k: keyof Row, err: string | undefined, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
                      <td className="px-2 py-2 align-top">
                        <Input className="h-8" value={String(r[k] ?? "")} onChange={(ev) => setRow(i, { [k]: ev.target.value } as Partial<Row>)} aria-invalid={!!err} aria-label={`${LABELS[k as string] ?? String(k)} for ${variantTitle(r.optionValues)}`} {...props} />
                        {err ? <p className="mt-1 text-xs text-danger">{err}</p> : null}
                      </td>
                    );
                    return (
                      <tr key={r.key} className={cn("border-t border-border", !r.active && "opacity-55")}>
                        {hasOptions ? <td className="px-4 py-2 align-top font-medium whitespace-nowrap">{variantTitle(r.optionValues)}</td> : null}
                        {cell("price", e("price"), { inputMode: "decimal", placeholder: "0" })}
                        {cell("mrp", e("mrp"), { inputMode: "decimal", placeholder: "—" })}
                        {cell("costPrice", e("costPrice"), { inputMode: "decimal", placeholder: "—" })}
                        {cell("sku", e("sku"), { maxLength: 64 })}
                        {r.existing ? (
                          <td className="px-2 py-2 align-top whitespace-nowrap">
                            <span className="tabular-nums">{r.onHand}</span>
                            {r.reserved ? <span className="block text-xs text-fg-muted">{r.reserved} reserved</span> : null}
                            {canEditStock ? <Link href={`${base}/inventory?q=${encodeURIComponent(r.sku || p.name)}`} className="block text-xs text-brand hover:underline">Adjust</Link> : null}
                          </td>
                        ) : (
                          cell("stock", e("stock"), { inputMode: "numeric" })
                        )}
                        {cell("lowStock", e("lowStock"), { inputMode: "numeric" })}
                        {hasOptions ? (
                          <td className="px-4 py-2 align-top">
                            <Checkbox checked={r.active} onChange={(ev) => setRow(i, { active: ev.target.checked })} aria-label={`Sell ${variantTitle(r.optionValues)}`} />
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {errors.variants ? <p className="px-5 pb-4 text-sm text-danger">{errors.variants}</p> : null}
          </Card>

          <Card>
            <CardHeader title="Specifications" description="Optional details shown on the product page (e.g. Material: Cotton)." />
            <CardBody className="space-y-2">
              {p.attributes.map((a, i) => (
                <div key={i} className="flex gap-2">
                  <Input aria-label="Attribute name" placeholder="Material" maxLength={40} value={a.name} onChange={(e) => set("attributes", p.attributes.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  <Input aria-label="Attribute value" placeholder="100% cotton" maxLength={200} value={a.value} onChange={(e) => set("attributes", p.attributes.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
                  <Button variant="ghost" size="icon" onClick={() => set("attributes", p.attributes.filter((_, j) => j !== i))} aria-label="Remove attribute">
                    <Trash2 />
                  </Button>
                </div>
              ))}
              {p.attributes.length < 30 ? (
                <Button variant="outline" size="sm" onClick={() => set("attributes", [...p.attributes, { name: "", value: "" }])}>
                  <Plus /> Add specification
                </Button>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Search engine listing" />
            <CardBody className="space-y-4">
              <Field label="URL handle" htmlFor="p-slug" hint="Leave blank to generate from the name." error={errors.slug}>
                <Input id="p-slug" value={p.slug} maxLength={80} placeholder="handwoven-linen-dress" onChange={(e) => set("slug", e.target.value.toLowerCase())} aria-invalid={!!errors.slug} />
              </Field>
              <Field label="Page title" htmlFor="p-seo-t" hint={`${p.seo.title.length}/70`}>
                <Input id="p-seo-t" maxLength={70} value={p.seo.title} placeholder={p.name} onChange={(e) => set("seo", { ...p.seo, title: e.target.value })} />
              </Field>
              <Field label="Meta description" htmlFor="p-seo-d" hint={`${p.seo.description.length}/170`}>
                <Textarea id="p-seo-d" className="min-h-16" maxLength={170} value={p.seo.description} onChange={(e) => set("seo", { ...p.seo, description: e.target.value })} />
              </Field>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Status" />
            <CardBody className="space-y-3">
              <Select aria-label="Status" value={p.status} onChange={(e) => set("status", e.target.value as EditorProduct["status"])}>
                <option value="DRAFT">Draft — hidden from customers</option>
                <option value="ACTIVE">Active — visible in your store</option>
                <option value="ARCHIVED">Archived</option>
              </Select>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Organisation" />
            <CardBody className="space-y-4">
              <Field label="Category" htmlFor="p-cat" error={errors.categoryId}>
                <Select id="p-cat" value={p.categoryId ?? ""} onChange={(e) => set("categoryId", e.target.value || null)}>
                  <option value="">Uncategorised</option>
                  {sortedCats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.depth ? "— " : ""}
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              {collections.length ? (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Collections</legend>
                  {collections.map((c) => (
                    <Checkbox key={c.id} label={<span className="font-normal">{c.name}</span>} checked={p.collectionIds.includes(c.id)} onChange={(e) => set("collectionIds", e.target.checked ? [...p.collectionIds, c.id] : p.collectionIds.filter((x) => x !== c.id))} />
                  ))}
                </fieldset>
              ) : null}
              <Field label="Brand / vendor" htmlFor="p-vendor">
                <Input id="p-vendor" maxLength={80} value={p.vendor} onChange={(e) => set("vendor", e.target.value)} />
              </Field>
              <Field label="Tags" htmlFor="p-tags" hint="Comma separated. Used for search and automated collections.">
                <Input id="p-tags" value={p.tagsText} onChange={(e) => set("tagsText", e.target.value)} placeholder="summer, cotton" />
              </Field>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Tax & shipping" />
            <CardBody className="space-y-4">
              <Field label="GST rate (included in price)" htmlFor="p-tax">
                <Select id="p-tax" value={String(p.taxRateBp)} onChange={(e) => set("taxRateBp", Number(e.target.value))}>
                  {[0, 500, 1200, 1800, 2800].map((bp) => (
                    <option key={bp} value={bp}>
                      {bp / 100}%
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Weight (grams)" htmlFor="p-weight">
                <Input id="p-weight" inputMode="numeric" value={p.weightGrams || ""} onChange={(e) => set("weightGrams", Math.max(0, Math.min(1_000_000, Number.parseInt(e.target.value || "0", 10) || 0)))} />
              </Field>
            </CardBody>
          </Card>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 backdrop-blur lg:left-[248px]">
        <div className="mx-auto flex max-w-7xl items-center justify-end gap-2 px-4 py-3 sm:px-6">
          {dirty ? <span className="mr-auto text-sm text-fg-muted">Unsaved changes</span> : null}
          {isNew ? (
            <>
              <Button variant="outline" onClick={() => submit("DRAFT")} loading={save.pending}>
                Save as draft
              </Button>
              <Button onClick={() => submit("ACTIVE")} loading={save.pending}>
                Save & publish
              </Button>
            </>
          ) : (
            <Button onClick={() => submit()} loading={save.pending} disabled={!dirty}>
              Save
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
