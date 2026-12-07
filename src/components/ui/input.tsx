import * as React from "react";
import { cn } from "@/lib/ui/cn";

const base =
  "w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-fg placeholder:text-fg-subtle transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/15";

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(base, "h-9", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(base, "min-h-24 py-2 leading-relaxed", className)} {...props} />;
}

export function Select({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(base, "h-9 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23868b96%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:14px] bg-[right_0.6rem_center] bg-no-repeat pr-8", className)} {...props}>
      {children}
    </select>
  );
}

export function Checkbox({ className, label, description, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label?: React.ReactNode; description?: React.ReactNode }) {
  const box = <input type="checkbox" className={cn("mt-0.5 size-4 shrink-0 rounded border-border-strong accent-[var(--brand)]", className)} {...props} />;
  if (!label) return box;
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm">
      {box}
      <span>
        <span className="font-medium text-fg">{label}</span>
        {description ? <span className="block text-fg-muted">{description}</span> : null}
      </span>
    </label>
  );
}

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("text-sm font-medium text-fg", className)} {...props} />;
}

/** Label + control + hint/error, wired with aria-describedby. */
export function Field({ label, htmlFor, hint, error, required, children, className, aside }: { label?: React.ReactNode; htmlFor?: string; hint?: React.ReactNode; error?: string | null; required?: boolean; children: React.ReactNode; className?: string; aside?: React.ReactNode }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label ? (
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={htmlFor}>
            {label}
            {required ? <span className="text-danger"> *</span> : null}
          </Label>
          {aside}
        </div>
      ) : null}
      {children}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} className="text-[13px] text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={htmlFor ? `${htmlFor}-hint` : undefined} className="text-[13px] text-fg-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
