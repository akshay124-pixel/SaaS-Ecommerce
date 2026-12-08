"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, ImagePlus, Loader2, Search, Upload } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/ui/cn";
import { listMediaAction } from "@/server/actions/merchant/catalog";
import type { MediaDto } from "@/server/services/media.service";

export type PickedImage = { url: string; assetId: string | null; alt: string };

/** Uploads one image through the authenticated upload route. Returns the stored asset. */
export async function uploadImage(storeId: string, file: File, folder: string): Promise<MediaDto> {
  const fd = new FormData();
  fd.set("storeId", storeId);
  fd.set("folder", folder);
  fd.set("file", file);
  const res = await fetch("/api/media/upload", { method: "POST", body: fd });
  const json = (await res.json().catch(() => null)) as { ok: boolean; data?: MediaDto; error?: { message: string } } | null;
  if (!json?.ok || !json.data) throw new Error(json?.error?.message ?? "Upload failed");
  return json.data;
}

export function useUploader(storeId: string, folder: string) {
  const [uploading, setUploading] = useState(0);
  const upload = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files).slice(0, 10);
      const done: MediaDto[] = [];
      setUploading((n) => n + list.length);
      for (const f of list) {
        try {
          done.push(await uploadImage(storeId, f, folder));
        } catch (e) {
          toast.error(`${f.name}: ${(e as Error).message}`);
        } finally {
          setUploading((n) => n - 1);
        }
      }
      return done;
    },
    [storeId, folder],
  );
  return { upload, uploading: uploading > 0 };
}

/**
 * Media library dialog: pick existing images or upload new ones. Only this store's assets are
 * listed (the server enforces that), and uploads are validated by content, not file extension.
 */
export function MediaPicker({ storeId, folder = "general", multiple = false, open, onOpenChange, onPick }: { storeId: string; folder?: string; multiple?: boolean; open: boolean; onOpenChange: (o: boolean) => void; onPick: (images: PickedImage[]) => void }) {
  const [items, setItems] = useState<MediaDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [selected, setSelected] = useState<MediaDto[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const { upload, uploading } = useUploader(storeId, folder);

  const load = useCallback(
    async (p: number, query: string) => {
      setLoading(true);
      const res = await listMediaAction(storeId, { q: query, page: p });
      setLoading(false);
      if (!res.ok) return toast.error(res.error.message);
      setItems((prev) => (p === 1 ? res.data.items : [...prev, ...res.data.items]));
      setPages(res.data.pages);
      setPage(p);
    },
    [storeId],
  );

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      setSelected([]);
      void load(1, q);
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [open, q, load]);

  const toggle = (m: MediaDto) => {
    if (!multiple) return setSelected([m]);
    setSelected((s) => (s.some((x) => x.id === m.id) ? s.filter((x) => x.id !== m.id) : [...s, m]));
  };

  const confirm = (list = selected) => {
    if (!list.length) return;
    onPick(list.map((m) => ({ url: m.url, assetId: m.id, alt: m.alt })));
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Media library" description="Choose an image or upload a new one (JPEG, PNG, WebP, GIF or AVIF, up to 4 MB)." wide>
        <div className="mb-4 flex flex-wrap gap-2">
          <div className="relative min-w-48 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
            <Input className="pl-8" placeholder="Search by file name or alt text" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search media" />
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            multiple={multiple}
            className="sr-only"
            tabIndex={-1}
            onChange={async (e) => {
              const files = e.target.files;
              if (!files?.length) return;
              const added = await upload(files);
              e.target.value = "";
              if (!added.length) return;
              setItems((prev) => [...added, ...prev]);
              if (!multiple) confirm([added[0]]);
              else setSelected((s) => [...s, ...added]);
            }}
          />
          <Button variant="outline" onClick={() => fileRef.current?.click()} loading={uploading}>
            <Upload /> Upload
          </Button>
        </div>
        {items.length ? (
          <ul className="grid max-h-[50dvh] grid-cols-3 gap-2 overflow-y-auto p-0.5 sm:grid-cols-5">
            {items.map((m) => {
              const on = selected.some((s) => s.id === m.id);
              return (
                <li key={m.id}>
                  <button type="button" onClick={() => toggle(m)} onDoubleClick={() => confirm([m])} aria-pressed={on} title={m.originalName} className={cn("group relative block aspect-square w-full overflow-hidden rounded-lg border-2 bg-surface-2", on ? "border-brand" : "border-transparent hover:border-border-strong")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.url} alt={m.alt || m.originalName} className="size-full object-cover" loading="lazy" />
                    {on ? (
                      <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-brand text-brand-fg">
                        <Check className="size-3" />
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
            {page < pages ? (
              <li className="col-span-full flex justify-center py-2">
                <Button variant="ghost" size="sm" onClick={() => load(page + 1, q)} loading={loading}>
                  Load more
                </Button>
              </li>
            ) : null}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border-strong py-12 text-center text-sm text-fg-muted">
            {loading ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-6" />}
            {loading ? "Loading…" : q ? "No images match your search." : "No images yet. Upload your first one."}
          </div>
        )}
        <div className="mt-5 flex items-center justify-between gap-2">
          <p className="text-sm text-fg-muted">{selected.length ? `${selected.length} selected` : multiple ? "Select one or more images" : "Select an image"}</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={() => confirm()} disabled={!selected.length}>
              {multiple ? "Add selected" : "Use image"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Single-image field with preview, change and remove. */
export function ImageField({ storeId, folder, value, onChange, label = "Image", aspect = "aspect-square" }: { storeId: string; folder?: string; value: PickedImage | null; onChange: (v: PickedImage | null) => void; label?: string; aspect?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setOpen(true)} className={cn("grid w-24 shrink-0 place-items-center overflow-hidden rounded-lg border border-dashed border-border-strong bg-surface-2 text-fg-subtle hover:border-brand", aspect)} aria-label={value ? `Change ${label.toLowerCase()}` : `Choose ${label.toLowerCase()}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {value ? <img src={value.url} alt={value.alt} className="size-full object-cover" /> : <ImagePlus className="size-5" />}
        </button>
        <div className="flex flex-col items-start gap-1">
          <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
            {value ? "Change" : "Choose image"}
          </Button>
          {value ? (
            <Button variant="link" size="sm" className="text-danger" onClick={() => onChange(null)}>
              Remove
            </Button>
          ) : null}
        </div>
      </div>
      <MediaPicker storeId={storeId} folder={folder} open={open} onOpenChange={setOpen} onPick={(imgs) => onChange(imgs[0] ?? null)} />
    </div>
  );
}
