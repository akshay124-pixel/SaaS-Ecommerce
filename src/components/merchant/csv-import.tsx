"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/alert";
import { useAction } from "@/lib/ui/use-action";
import { importProductsCsvAction } from "@/server/actions/merchant/catalog";
import { PRODUCT_CSV_HEADERS_PUBLIC } from "@/features/products/csv-headers";

export function CsvImport({ storeId }: { storeId: string }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const imp = useAction(importProductsCsvAction, { silent: true });
  const [summary, setSummary] = useState<{ created: number; updated: number; errors: { row: number; message: string }[] } | null>(null);
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setFile(null); setSummary(null); } }}>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Upload /> Import
      </Button>
      <DialogContent title="Import products from CSV" description="Rows sharing a handle become variants of one product. Existing products (matched by handle) are updated; stock of existing variants is not overwritten.">
        <div className="space-y-4">
          <p className="text-sm text-fg-muted">
            Columns: <code className="text-xs">{PRODUCT_CSV_HEADERS_PUBLIC.join(", ")}</code>. Prices in rupees. Tip: export your products first to get a template.
          </p>
          <input ref={input} type="file" accept=".csv,text/csv" className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:text-sm file:font-medium" onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-label="CSV file" />
          {imp.error ? <Alert tone="danger">{imp.error}</Alert> : null}
          {summary ? (
            <Alert tone={summary.errors.length ? "warning" : "success"} title={`${summary.created} created, ${summary.updated} updated`}>
              {summary.errors.length ? (
                <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-4">
                  {summary.errors.slice(0, 50).map((e, i) => (
                    <li key={i}>
                      Row {e.row}: {e.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </Alert>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button
              disabled={!file}
              loading={imp.pending}
              onClick={async () => {
                if (!file) return;
                if (file.size > 2_000_000) return void setSummary({ created: 0, updated: 0, errors: [{ row: 0, message: "File is larger than 2 MB" }] });
                const res = await imp.run(storeId, await file.text());
                if (res.ok) setSummary(res.data);
              }}
            >
              Import
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
