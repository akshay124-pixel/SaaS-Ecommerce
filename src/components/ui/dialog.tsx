"use client";

import * as React from "react";
import { AlertDialog, Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/ui/cn";
import { Button } from "./button";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({ title, description, children, className, wide }: { title: React.ReactNode; description?: React.ReactNode; children: React.ReactNode; className?: string; wide?: boolean }) {
  return (
    <D.Portal>
      <D.Overlay className="animate-overlay-in fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
      <D.Content className={cn("animate-fade-in fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border bg-surface p-6 shadow-pop", wide ? "max-w-3xl" : "max-w-lg", className)}>
        <div className="mb-4 pr-8">
          <D.Title className="text-lg font-semibold text-fg">{title}</D.Title>
          {description ? <D.Description className="mt-1 text-sm text-fg-muted">{description}</D.Description> : <D.Description className="sr-only">{typeof title === "string" ? title : "Dialog"}</D.Description>}
        </div>
        {children}
        <D.Close className="absolute top-4 right-4 rounded-md p-1.5 text-fg-muted hover:bg-surface-2 hover:text-fg" aria-label="Close">
          <X className="size-4" />
        </D.Close>
      </D.Content>
    </D.Portal>
  );
}

/** Side panel (mobile nav, filters, cart). */
export function SheetContent({ title, children, side = "right", className }: { title: string; children: React.ReactNode; side?: "left" | "right"; className?: string }) {
  return (
    <D.Portal>
      <D.Overlay className="animate-overlay-in fixed inset-0 z-50 bg-black/40" />
      <D.Content className={cn("fixed top-0 bottom-0 z-50 flex w-[min(92vw,380px)] flex-col bg-surface shadow-pop", side === "right" ? "animate-slide-in right-0" : "left-0", className)}>
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <D.Title className="font-semibold">{title}</D.Title>
          <D.Description className="sr-only">{title}</D.Description>
          <D.Close className="rounded-md p-1.5 text-fg-muted hover:bg-surface-2" aria-label="Close">
            <X className="size-4" />
          </D.Close>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </D.Content>
    </D.Portal>
  );
}

/**
 * Confirmation for destructive / consequential actions. `onConfirm` may be async; the dialog
 * stays open (with a spinner) until it resolves, and closes only on success.
 */
export function ConfirmDialog({ trigger, title, description, confirmLabel = "Confirm", tone = "danger", onConfirm, children }: { trigger: React.ReactNode; title: string; description?: React.ReactNode; confirmLabel?: string; tone?: "danger" | "primary"; onConfirm: () => Promise<boolean | void> | boolean | void; children?: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  return (
    <AlertDialog.Root open={open} onOpenChange={(o) => !busy && setOpen(o)}>
      <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="animate-overlay-in fixed inset-0 z-50 bg-black/40" />
        <AlertDialog.Content className="animate-fade-in fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-surface p-6 shadow-pop">
          <AlertDialog.Title className="text-lg font-semibold">{title}</AlertDialog.Title>
          <AlertDialog.Description asChild>
            <div className="mt-2 text-sm text-fg-muted">{description}</div>
          </AlertDialog.Description>
          {children ? <div className="mt-4">{children}</div> : null}
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="outline" disabled={busy}>
                Cancel
              </Button>
            </AlertDialog.Cancel>
            <Button
              variant={tone === "danger" ? "danger" : "primary"}
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await onConfirm();
                  if (r !== false) setOpen(false);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
