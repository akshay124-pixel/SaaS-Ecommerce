import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/ui/cn";

export function PageHeader({ title, description, actions, back, className }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string }; className?: string }) {
  return (
    <div className={cn("mb-6", className)}>
      {back ? (
        <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
          <ChevronLeft className="size-4" aria-hidden />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-fg">{title}</h1>
          {description ? <p className="mt-1 max-w-2xl text-sm text-fg-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: string; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
      {icon ? <div className="mb-4 grid size-12 place-items-center rounded-full bg-surface-2 text-fg-muted [&_svg]:size-5">{icon}</div> : null}
      <h3 className="text-base font-semibold text-fg">{title}</h3>
      {description ? <p className="mt-1 max-w-sm text-sm text-fg-muted">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-surface-2", className)} aria-hidden />;
}

export function Pagination({ page, pages, hrefFor }: { page: number; pages: number; hrefFor: (p: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-2 px-1 pt-4 text-sm">
      <span className="text-fg-muted">
        Page {page} of {pages}
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link className="inline-flex h-8 items-center gap-1 rounded-lg border border-border-strong px-3 hover:bg-surface-2" href={hrefFor(page - 1)}>
            <ChevronLeft className="size-4" aria-hidden /> Previous
          </Link>
        ) : null}
        {page < pages ? (
          <Link className="inline-flex h-8 items-center gap-1 rounded-lg border border-border-strong px-3 hover:bg-surface-2" href={hrefFor(page + 1)}>
            Next <ChevronRight className="size-4" aria-hidden />
          </Link>
        ) : null}
      </div>
    </nav>
  );
}

export function StatCard({ label, value, hint, delta, className }: { label: string; value: React.ReactNode; hint?: React.ReactNode; delta?: number | null; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-border bg-surface p-4 shadow-card", className)}>
      <p className="text-[13px] font-medium text-fg-muted">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight tabular-nums text-fg">{value}</p>
      <div className="mt-1 flex items-center gap-2 text-xs">
        {delta !== undefined && delta !== null ? <span className={cn("font-medium tabular-nums", delta > 0 ? "text-success" : delta < 0 ? "text-danger" : "text-fg-muted")}>{delta > 0 ? "+" : ""}{delta.toFixed(1)}%</span> : null}
        {hint ? <span className="text-fg-subtle">{hint}</span> : null}
      </div>
    </div>
  );
}

export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="overflow-x-auto">
      <table className={cn("w-full min-w-[640px] border-collapse text-sm [&_td]:border-t [&_td]:border-border [&_td]:px-4 [&_td]:py-3 [&_th]:bg-surface-2/60 [&_th]:px-4 [&_th]:py-2.5 [&_th:where(:not(.text-right,.text-center))]:text-left [&_th]:text-xs [&_th]:font-medium [&_th]:text-fg-muted [&_tr:hover_td]:bg-surface-2/40", className)} {...props} />
    </div>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-border-strong bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-fg-muted">{children}</kbd>;
}

export function DescriptionList({ items, className }: { items: { label: string; value: React.ReactNode }[]; className?: string }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[minmax(120px,auto)_1fr]", className)}>
      {items.map((i) => (
        <React.Fragment key={i.label}>
          <dt className="text-fg-muted">{i.label}</dt>
          <dd className="text-fg">{i.value}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}
