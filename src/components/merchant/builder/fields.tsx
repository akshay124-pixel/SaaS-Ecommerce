"use client";

import { useEffect, useId, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, Search, Trash2, X } from "lucide-react";
import type { FieldDef } from "@/features/builder/fields";
import { cn } from "@/lib/ui/cn";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea, Checkbox } from "@/components/ui/input";
import { Switch } from "@/components/ui/menu";
import { ImageField } from "@/components/merchant/media-picker";
import { RichTextEditor } from "@/components/merchant/rich-text";
import { searchProductsAction } from "@/server/actions/merchant/catalog";

export type PickerData = {
  storeId: string;
  categories: { id: string; name: string }[];
  collections: { id: string; name: string }[];
  productNames: Record<string, string>;
};

type Obj = Record<string, unknown>;

export function getPath(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Obj)[k] : undefined), obj);
}
export function setPath<T>(obj: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split(".");
  const base = (obj && typeof obj === "object" ? obj : {}) as Obj;
  return { ...base, [head]: rest.length ? setPath(base[head], rest.join("."), value) : value } as T;
}

function Row({ label, htmlFor, help, children, inline }: { label: string; htmlFor?: string; help?: string; children: React.ReactNode; inline?: boolean }) {
  return (
    <div className={cn(inline ? "flex items-center justify-between gap-3" : "space-y-1.5")}>
      <label htmlFor={htmlFor} className="block text-xs font-medium text-fg-muted">
        {label}
      </label>
      {children}
      {help ? <p className="text-xs text-fg-subtle">{help}</p> : null}
    </div>
  );
}

/** ISO string ⇄ value for <input type="datetime-local"> in the browser's timezone. */
function toLocalInput(iso: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function ColorControl({ id, value, allowEmpty, onChange }: { id: string; value: string; allowEmpty?: boolean; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  const [prev, setPrev] = useState(value);
  // Re-sync the text box when the value changes from outside (picker, reset).
  if (prev !== value) {
    setPrev(value);
    setText(value);
  }
  return (
    <div className="flex items-center gap-2">
      <input type="color" aria-label="Pick colour" className="h-9 w-10 cursor-pointer rounded border border-border bg-surface p-0.5" value={value || "#ffffff"} onChange={(e) => onChange(e.target.value.toUpperCase())} />
      <Input
        id={id}
        className="font-mono"
        maxLength={7}
        placeholder={allowEmpty ? "Theme default" : "#000000"}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) onChange(e.target.value.toUpperCase());
        }}
      />
      {allowEmpty && value ? (
        <Button type="button" variant="ghost" size="icon" aria-label="Use theme default" onClick={() => onChange("")}>
          <X />
        </Button>
      ) : null}
    </div>
  );
}

function ProductMulti({ data, value, max, onChange }: { data: PickerData; value: string[]; max: number; onChange: (v: string[], names: Record<string, string>) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ id: string; name: string }[]>([]);
  const [names, setNames] = useState<Record<string, string>>(data.productNames);
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      const r = await searchProductsAction(data.storeId, q);
      if (live && r.ok) setResults(r.data.map((p) => ({ id: p.id, name: p.name })));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, data.storeId]);
  const add = (p: { id: string; name: string }) => {
    if (value.includes(p.id) || value.length >= max) return;
    const n = { ...names, [p.id]: p.name };
    setNames(n);
    onChange([...value, p.id], n);
  };
  return (
    <div className="space-y-2">
      {value.length ? (
        <ul className="space-y-1">
          {value.map((id, i) => (
            <li key={id} className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-sm">
              <span className="flex-1 truncate">{names[id] ?? "Product unavailable"}</span>
              <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="Move up" disabled={i === 0} onClick={() => onChange(swap(value, i, -1), names)}>
                <ArrowUp />
              </Button>
              <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Remove ${names[id] ?? "product"}`} onClick={() => onChange(value.filter((x) => x !== id), names)}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-fg-subtle">No products picked yet.</p>
      )}
      {value.length < max ? (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
            <Input aria-label="Search products" className="pl-8" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <ul className="max-h-40 overflow-y-auto rounded-md border border-border">
            {results
              .filter((r) => !value.includes(r.id))
              .slice(0, 12)
              .map((r) => (
                <li key={r.id}>
                  <button type="button" className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-surface-2" onClick={() => add(r)}>
                    <Plus className="size-3.5 text-fg-subtle" aria-hidden /> <span className="truncate">{r.name}</span>
                  </button>
                </li>
              ))}
            {!results.length ? <li className="px-2 py-1.5 text-xs text-fg-subtle">No matching products</li> : null}
          </ul>
        </>
      ) : null}
    </div>
  );
}

function swap<T>(list: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const n = [...list];
  [n[i], n[j]] = [n[j], n[i]];
  return n;
}

function ListControl({ field, value, data, onChange }: { field: Extract<FieldDef, { kind: "list" }>; value: Obj[]; data: PickerData; onChange: (v: Obj[]) => void }) {
  const [open, setOpen] = useState<number | null>(value.length === 1 ? 0 : null);
  return (
    <div className="space-y-2">
      {value.map((item, i) => {
        const title = String(item[field.titleKey] ?? "").trim() || `${field.itemLabel} ${i + 1}`;
        return (
          <div key={i} className="rounded-md border border-border">
            <div className="flex items-center gap-1 pr-1">
              <button type="button" className="flex min-w-0 flex-1 items-center gap-1.5 px-2 py-2 text-left text-sm" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                {open === i ? <ChevronDown className="size-4 shrink-0" aria-hidden /> : <ChevronRight className="size-4 shrink-0" aria-hidden />}
                <span className="truncate">{title}</span>
              </button>
              <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Move ${title} up`} disabled={i === 0} onClick={() => onChange(swap(value, i, -1))}>
                <ArrowUp />
              </Button>
              <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Move ${title} down`} disabled={i === value.length - 1} onClick={() => onChange(swap(value, i, 1))}>
                <ArrowDown />
              </Button>
              <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Remove ${title}`} onClick={() => onChange(value.filter((_, j) => j !== i))}>
                <Trash2 />
              </Button>
            </div>
            {open === i ? (
              <div className="space-y-3 border-t border-border p-3">
                <Fields fields={field.fields} value={item} data={data} onChange={(v) => onChange(value.map((x, j) => (j === i ? v : x)))} />
              </div>
            ) : null}
          </div>
        );
      })}
      {value.length < field.max ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            onChange([...value, structuredClone(field.newItem)]);
            setOpen(value.length);
          }}
        >
          <Plus /> Add {field.itemLabel.toLowerCase()}
        </Button>
      ) : (
        <p className="text-xs text-fg-subtle">Maximum of {field.max} reached.</p>
      )}
    </div>
  );
}

export function FieldControl({ field, value, data, onChange }: { field: FieldDef; value: unknown; data: PickerData; onChange: (v: unknown) => void }) {
  const id = useId();
  switch (field.kind) {
    case "heading":
      return <h4 className="pt-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase">{field.label}</h4>;
    case "text":
    case "video":
      return (
        <Row label={field.label} htmlFor={id} help={field.help}>
          <Input id={id} maxLength={field.kind === "text" ? field.max : 500} placeholder={field.kind === "text" ? field.placeholder : "https://"} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />
        </Row>
      );
    case "textarea":
      return (
        <Row label={field.label} htmlFor={id} help={field.help}>
          <Textarea id={id} rows={field.rows ?? 3} maxLength={field.max} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />
        </Row>
      );
    case "richtext":
      return (
        <Row label={field.label} help={field.help}>
          <RichTextEditor ariaLabel={field.label} value={String(value ?? "")} onChange={onChange} minHeight={140} />
        </Row>
      );
    case "number":
      return (
        <Row label={field.label} htmlFor={id} help={field.help}>
          <Input
            id={id}
            type="number"
            min={field.min}
            max={field.max}
            step={field.step ?? 1}
            value={value === undefined || value === null ? "" : String(value)}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (e.target.value !== "" && Number.isFinite(n)) onChange(Math.min(field.max, Math.max(field.min, n)));
            }}
          />
        </Row>
      );
    case "select":
      return (
        <Row label={field.label} htmlFor={id} help={field.help}>
          <Select id={id} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
            {field.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Row>
      );
    case "segmented":
      return (
        <Row label={field.label}>
          <div role="radiogroup" aria-label={field.label} className="flex flex-wrap gap-1 rounded-lg bg-surface-2 p-1">
            {field.options.map((o) => (
              <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={cn("flex-1 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap", value === o.value ? "bg-surface text-fg shadow-card" : "text-fg-muted hover:text-fg")}>
                {o.label}
              </button>
            ))}
          </div>
        </Row>
      );
    case "toggle":
      return (
        <Row label={field.label} htmlFor={id} help={field.help} inline>
          <Switch id={id} checked={value === true} onCheckedChange={(c) => onChange(c)} />
        </Row>
      );
    case "color":
      return (
        <Row label={field.label} htmlFor={id}>
          <ColorControl id={id} value={String(value ?? "")} allowEmpty={field.allowEmpty} onChange={onChange} />
        </Row>
      );
    case "image": {
      const v = (value ?? {}) as { url?: string; alt?: string };
      return (
        <div className="space-y-2">
          <ImageField storeId={data.storeId} folder="website" label={field.label} aspect="aspect-video" value={v.url ? { url: v.url, alt: v.alt ?? "", assetId: null } : null} onChange={(img) => onChange(img ? { url: img.url, alt: img.alt || v.alt || "" } : { url: "", alt: "" })} />
          {v.url ? (
            <Row label="Image description (alt text)" htmlFor={`${id}-alt`} help="Describe the image for screen readers and search engines.">
              <Input id={`${id}-alt`} maxLength={200} value={v.alt ?? ""} onChange={(e) => onChange({ ...v, alt: e.target.value })} />
            </Row>
          ) : null}
          {field.help ? <p className="text-xs text-fg-subtle">{field.help}</p> : null}
        </div>
      );
    }
    case "link": {
      const v = (value ?? {}) as { label?: string; href?: string };
      return (
        <fieldset className="space-y-1.5">
          <legend className="mb-1.5 text-xs font-medium text-fg-muted">{field.label}</legend>
          <div className="grid grid-cols-2 gap-2">
            <Input aria-label={`${field.label} text`} maxLength={60} placeholder="Text" value={v.label ?? ""} onChange={(e) => onChange({ ...v, label: e.target.value })} />
            <Input aria-label={`${field.label} link`} maxLength={500} placeholder="/shop or https://" value={v.href ?? ""} onChange={(e) => onChange({ ...v, href: e.target.value })} />
          </div>
        </fieldset>
      );
    }
    case "datetime":
      return (
        <Row label={field.label} htmlFor={id} help={field.help}>
          <Input id={id} type="datetime-local" value={toLocalInput(String(value ?? ""))} onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : "")} />
        </Row>
      );
    case "collection":
      return (
        <Row label={field.label} htmlFor={id}>
          <Select id={id} value={String(value ?? "")} onChange={(e) => onChange(e.target.value || null)}>
            <option value="">Choose a collection…</option>
            {data.collections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          {!data.collections.length ? <p className="text-xs text-fg-subtle">Create a collection under Products → Collections first.</p> : null}
        </Row>
      );
    case "category-multi": {
      const sel = Array.isArray(value) ? (value as string[]) : [];
      return (
        <Row label={field.label} help={field.help ?? "Leave empty to show all top categories."}>
          <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-border p-2">
            {data.categories.length ? (
              data.categories.map((c) => <Checkbox key={c.id} label={c.name} checked={sel.includes(c.id)} onChange={(e) => onChange(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} />)
            ) : (
              <p className="text-xs text-fg-subtle">No categories yet.</p>
            )}
          </div>
        </Row>
      );
    }
    case "product-multi":
      return (
        <Row label={field.label}>
          <ProductMulti data={data} max={field.max} value={Array.isArray(value) ? (value as string[]) : []} onChange={(v, names) => { Object.assign(data.productNames, names); onChange(v); }} />
        </Row>
      );
    case "list":
      return (
        <Row label={field.label}>
          <ListControl field={field} data={data} value={Array.isArray(value) ? (value as Obj[]) : []} onChange={onChange} />
        </Row>
      );
  }
}

/** Product-source sections only show the picker relevant to the chosen source. */
function visible(f: FieldDef, value: Obj) {
  if (!("key" in f) || !("source" in value)) return true;
  if (f.key === "collectionId") return value.source === "collection";
  if (f.key === "productIds") return value.source === "manual";
  return true;
}

/** Renders a list of field descriptors against one settings object. Keys may be dotted (style.background). */
export function Fields({ fields, value, data, onChange }: { fields: FieldDef[]; value: Obj; data: PickerData; onChange: (v: Obj) => void }) {
  return (
    <>
      {fields.filter((f) => visible(f, value)).map((f, i) => (
        <FieldControl key={"key" in f ? f.key : `h${i}`} field={f} data={data} value={"key" in f ? getPath(value, f.key) : undefined} onChange={(v) => "key" in f && onChange(setPath(value, f.key, v))} />
      ))}
    </>
  );
}
