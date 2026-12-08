"use client";

import { useRef, useState } from "react";
import { Check, ChevronDown, ImagePlus, LoaderCircle, Palette, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { BUSINESS_CATEGORIES } from "@/config/store";
import { FONT_IDS, FONT_LABELS } from "@/features/themes/settings";
import { STYLE_OPTIONS, type StudioBrief } from "@/features/ai-studio/brief";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { MediaPicker, uploadImage, type PickedImage } from "@/components/merchant/media-picker";
import { cn } from "@/lib/ui/cn";

export type BriefForm = Partial<StudioBrief>;
export type BrandAsset = { id: string; url: string; alt: string };
export type Assets = Record<string, BrandAsset>;

const goals = ["Promote new arrivals", "Highlight best sellers", "Improve product discovery", "Showcase premium products", "Highlight discounts", "Promote collections", "Encourage WhatsApp inquiries", "Optimize mobile shopping"];
const samples = [
  ["#d5f2df", "#154f41"], ["#f2e1c5", "#573b29"], ["#e8eaec", "#292d32"], ["#d9ff60", "#252d37"],
  ["#f5d9bd", "#884b41"], ["#ffe0eb", "#843a6a"], ["#dce7fc", "#294679"], ["#e7ecd3", "#38523b"],
];
const styleFonts = ["var(--font-manrope)", "var(--font-playfair)", "var(--font-dm-sans)", "var(--font-space-grotesk)", "var(--font-cormorant)", "var(--font-outfit)", "var(--font-inter)", "var(--font-lora)"];

function SectionDetails({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group/section border-t border-border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-4 text-sm font-semibold marker:hidden">
        {title}<ChevronDown className="size-4 text-fg-subtle transition-transform group-open/section:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-4 pb-5">{children}</div>
    </details>
  );
}

export function BrandBrief({ storeId, brief, assets, onChange, onAssets, disabled }: {
  storeId: string; brief: BriefForm; assets: Assets; onChange: (patch: BriefForm) => void; onAssets: (assets: BrandAsset[]) => void; disabled: boolean;
}) {
  const [picker, setPicker] = useState<"logo" | "reference" | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [newColor, setNewColor] = useState("#17624e");
  const file = useRef<HTMLInputElement>(null);
  const logo = brief.logoAssetId ? assets[brief.logoAssetId] : null;
  const colors = brief.colors ?? [];
  const references = brief.referenceAssetIds ?? [];
  const selectedStyle = brief.style ?? "AI decides";

  async function uploadLogo(selected?: File) {
    if (!selected || uploading || disabled) return;
    setUploading(true);
    try {
      const item = await uploadImage(storeId, selected, "branding");
      onAssets([{ id: item.id, url: item.url, alt: item.alt }]);
      onChange({ logoAssetId: item.id });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Logo upload failed. Please try again.");
    } finally {
      setUploading(false);
      if (file.current) file.current.value = "";
    }
  }

  function picked(images: PickedImage[]) {
    const items = images.flatMap((image) => image.assetId ? [{ id: image.assetId, url: image.url, alt: image.alt }] : []);
    onAssets(items);
    if (picker === "logo" && items[0]) onChange({ logoAssetId: items[0].id });
    if (picker === "reference") onChange({ referenceAssetIds: Array.from(new Set([...references, ...items.map((item) => item.id)])).slice(0, 4) });
  }

  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Business name" htmlFor="studio-name" required>
          <Input id="studio-name" maxLength={100} required value={brief.businessName ?? ""} onChange={(e) => onChange({ businessName: e.target.value })} />
        </Field>
        <Field label="Business category" htmlFor="studio-category" required>
          <Input id="studio-category" list="studio-categories" maxLength={100} required value={brief.category ?? ""} onChange={(e) => onChange({ category: e.target.value })} />
          <datalist id="studio-categories">{BUSINESS_CATEGORIES.map((item) => <option key={item.value} value={item.label} />)}</datalist>
        </Field>
      </div>
      <Field label="Describe your store" htmlFor="studio-description" required>
        <Textarea id="studio-description" className="min-h-32 resize-y text-[15px]" required maxLength={2400} value={brief.description ?? ""} onChange={(e) => onChange({ description: e.target.value })} placeholder="What do you sell, who shops with you, and how should your storefront feel?" />
      </Field>
      <SectionDetails title="Brand assets and colours">
        <div onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); void uploadLogo(e.dataTransfer.files[0]); }}
          className={cn("flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-4", dragging ? "border-brand bg-brand-soft" : "border-border-strong bg-surface-2/60")}>
          <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-surface">
            {uploading ? <LoaderCircle className="size-5 animate-spin" aria-label="Uploading logo" /> : logo ?
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={logo.url} alt="Selected brand logo" className="size-full object-contain p-1" /> : <ImagePlus className="size-5 text-brand" aria-hidden />}
          </span>
          <div className="min-w-0 flex-1"><p className="text-sm font-semibold">Brand logo</p><p className="text-xs text-fg-muted">Drop an image here to guide your colour palette.</p></div>
          <input ref={file} type="file" aria-label="Upload brand logo" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" className="sr-only" tabIndex={-1} onChange={(e) => void uploadLogo(e.target.files?.[0])} />
          <div className="flex items-center gap-1">
            <Button size="sm" variant="outline" disabled={uploading} onClick={() => file.current?.click()}><Upload /> Upload logo</Button>
            <Button variant="ghost" size="sm" onClick={() => setPicker("logo")}>Library</Button>
          </div>
        </div>
        {brief.logoAssetId && <Button variant="link" size="sm" onClick={() => onChange({ logoAssetId: undefined })}>Remove logo from brief</Button>}
        <div className="space-y-2">
          <p className="text-sm font-medium">Brand colours</p>
          <div className="flex flex-wrap items-center gap-2">
            {colors.map((color) => <button type="button" key={color} aria-label={`Remove colour ${color}`} onClick={() => onChange({ colors: colors.filter((c) => c !== color) })} className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 font-mono text-xs"><span className="size-3 rounded-full border border-black/10" style={{ backgroundColor: color }} />{color}<X className="size-3" /></button>)}
            {colors.length < 4 && <><input type="color" aria-label="Brand colour to add" className="size-8 cursor-pointer rounded border border-border bg-surface" value={newColor} onChange={(e) => setNewColor(e.target.value)} /><Button size="sm" variant="outline" disabled={colors.includes(newColor)} onClick={() => onChange({ colors: [...colors, newColor] })}><Palette /> Add colour</Button></>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {references.map((id) => <button type="button" key={id} aria-label={`Remove reference ${assets[id]?.alt || references.indexOf(id) + 1}`} className="relative size-14 overflow-hidden rounded-lg border border-border" onClick={() => onChange({ referenceAssetIds: references.filter((value) => value !== id) })}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {assets[id] && <img src={assets[id].url} alt="" className="size-full object-cover" />}<X className="absolute top-0.5 right-0.5 size-4 rounded-full bg-white text-black" />
          </button>)}
          {references.length < 4 && <Button variant="outline" size="sm" onClick={() => setPicker("reference")}><ImagePlus /> Add reference images</Button>}
        </div>
      </SectionDetails>
      <SectionDetails title="Style and typography">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Design style">
          {STYLE_OPTIONS.map((style, i) => (
            <button key={style} type="button" aria-pressed={style === selectedStyle} onClick={() => onChange({ style })}
              className={cn("min-w-0 overflow-hidden rounded-xl border text-left transition-colors", selectedStyle === style ? "border-brand ring-1 ring-brand" : "border-border hover:border-brand")}>
              <span className="relative block px-3 py-2 text-2xl" aria-hidden style={{ background: samples[i][0], color: samples[i][1], fontFamily: styleFonts[i] }} >Aa{selectedStyle === style && <Check className="absolute top-2 right-2 size-4" />}</span>
              <span className="block p-2 text-xs font-medium">{style}</span>
            </button>
          ))}
        </div>
        <Field label="Preferred typography" htmlFor="studio-type"><Select id="studio-type" value={brief.typography ?? ""} onChange={(e) => onChange({ typography: e.target.value })}><option value="">Let AI choose</option>{FONT_IDS.map((font) => <option key={font} value={FONT_LABELS[font]}>{FONT_LABELS[font]}</option>)}</Select></Field>
        <Field label="Brand guidelines" htmlFor="studio-guidelines"><Textarea id="studio-guidelines" maxLength={900} value={brief.guidelines ?? ""} onChange={(e) => onChange({ guidelines: e.target.value })} placeholder="Colours, photography, words or styles to use or avoid" /></Field>
      </SectionDetails>
      <SectionDetails title="Audience, products and goals">
        <div className="grid gap-3 sm:grid-cols-2">
          {([["products","Products you sell"],["audience","Target audience"],["pricePositioning","Price positioning"],["personality","Brand personality"],["market","Geographic market"],["location","Business location"],["language","Storefront language"]] as const).map(([key,label]) => (
            <Field key={key} htmlFor={`studio-${key}`} label={label}><Input id={`studio-${key}`} maxLength={120} value={brief[key] ?? ""} onChange={(e) => onChange({ [key]: e.target.value })} /></Field>
          ))}
        </div>
        <div className="space-y-2"><p className="text-sm font-medium">Shopping goals</p><div className="flex flex-wrap gap-1.5">
          {goals.map((goal) => { const checked = brief.goals?.includes(goal) ?? false; return <button key={goal} type="button" aria-pressed={checked} onClick={() => onChange({ goals: checked ? brief.goals?.filter((g) => g !== goal) : [...(brief.goals ?? []), goal] })} className={cn("rounded-full border px-2.5 py-1.5 text-xs", checked ? "border-brand bg-brand-soft text-brand" : "border-border text-fg-muted")}>{goal}</button>; })}
        </div></div>
      </SectionDetails>
      {picker && <MediaPicker open onOpenChange={(open) => { if (!open) setPicker(null); }} multiple={picker === "reference"} folder="branding" storeId={storeId} onPick={picked} />}
    </fieldset>
  );
}
