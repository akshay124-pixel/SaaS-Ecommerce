"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, ImageIcon, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/misc";
import { useAction } from "@/lib/ui/use-action";
import { updateMediaAltAction, deleteMediaAction } from "@/server/actions/merchant/catalog";
import type { MediaDto } from "@/server/services/media.service";
import { useUploader } from "./media-picker";

const FOLDERS = ["general", "products", "branding", "banners", "collections", "pages"];
const size = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);

export function MediaLibrary({ storeId, items, canEdit, q, folder }: { storeId: string; items: MediaDto[]; canEdit: boolean; q: string; folder: string }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadFolder, setUploadFolder] = useState(folder || "general");
  const { upload, uploading } = useUploader(storeId, uploadFolder);
  const [open, setOpen] = useState<MediaDto | null>(null);
  const [alt, setAlt] = useState("");
  const saveAlt = useAction(updateMediaAltAction, { success: "Alt text saved" });
  const del = useAction(deleteMediaAction, { success: "Image deleted", onSuccess: () => setOpen(null) });

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <form method="get" className="flex flex-1 flex-wrap gap-2" role="search">
          <Input name="q" defaultValue={q} placeholder="Search file name or alt text" className="min-w-48 flex-1" aria-label="Search media" />
          <Select name="folder" defaultValue={folder} className="w-auto" aria-label="Folder">
            <option value="">All folders</option>
            {FOLDERS.map((f) => (
              <option key={f} value={f}>
                {f[0].toUpperCase() + f.slice(1)}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="secondary">
            Filter
          </Button>
        </form>
        {canEdit ? (
          <div className="flex gap-2">
            <Select value={uploadFolder} onChange={(e) => setUploadFolder(e.target.value)} className="w-auto" aria-label="Upload to folder">
              {FOLDERS.map((f) => (
                <option key={f} value={f}>
                  Upload to {f}
                </option>
              ))}
            </Select>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              className="sr-only"
              tabIndex={-1}
              onChange={async (e) => {
                if (!e.target.files?.length) return;
                const done = await upload(e.target.files);
                e.target.value = "";
                if (done.length) {
                  toast.success(`${done.length} image(s) uploaded`);
                  router.refresh();
                }
              }}
            />
            <Button onClick={() => fileRef.current?.click()} loading={uploading}>
              <Upload /> Upload
            </Button>
          </div>
        ) : null}
      </div>
      {items.length ? (
        <ul className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 lg:grid-cols-6">
          {items.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => { setOpen(m); setAlt(m.alt); }} className="group block w-full text-left">
                <span className="block aspect-square overflow-hidden rounded-lg border border-border bg-surface-2 group-hover:border-border-strong">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.url} alt={m.alt || m.originalName} loading="lazy" className="size-full object-cover" />
                </span>
                <span className="mt-1 block truncate text-xs text-fg-muted">{m.originalName || "image"}</span>
                {!m.alt ? <span className="block text-[11px] text-warning">No alt text</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={<ImageIcon />} title={q || folder ? "No images match" : "No images yet"} description="Upload product photos, banners and your logo. JPEG, PNG, WebP, GIF or AVIF up to 4 MB." />
      )}

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        {open ? (
          <DialogContent title={open.originalName || "Image"} description={`${open.folder} · ${size(open.bytes)}${open.width ? ` · ${open.width}×${open.height}` : ""}`} wide>
            <div className="grid gap-5 md:grid-cols-[1fr_280px]">
              <div className="grid place-items-center overflow-hidden rounded-lg bg-surface-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={open.url} alt={open.alt} className="max-h-[50dvh] object-contain" />
              </div>
              <div className="space-y-4">
                <Field label="Alt text" htmlFor="m-alt" hint="Describe the image for screen readers and search engines.">
                  <Input id="m-alt" maxLength={300} value={alt} onChange={(e) => setAlt(e.target.value)} disabled={!canEdit} />
                </Field>
                {canEdit ? (
                  <Button size="sm" loading={saveAlt.pending} disabled={alt === open.alt} onClick={async () => { const r = await saveAlt.run(storeId, open.id, alt); if (r.ok) setOpen({ ...open, alt }); }}>
                    Save alt text
                  </Button>
                ) : null}
                <Button size="sm" variant="outline" className="w-full" onClick={() => navigator.clipboard.writeText(open.url).then(() => toast.success("Link copied"))}>
                  <Copy /> Copy image link
                </Button>
                {canEdit ? (
                  <ConfirmDialog
                    title="Delete this image?"
                    description="Images still used by products, collections, branding, your website or past orders can't be deleted. You'll be told where it's used."
                    confirmLabel="Delete"
                    onConfirm={async () => (await del.run(storeId, open.id)).ok}
                    trigger={
                      <Button size="sm" variant="danger-outline" className="w-full">
                        <Trash2 /> Delete
                      </Button>
                    }
                  />
                ) : null}
              </div>
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </Card>
  );
}
