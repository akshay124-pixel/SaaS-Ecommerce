import Link from "next/link";
import { ArrowRight, Check, ChevronRight, Image as ImageIcon, LayoutTemplate } from "lucide-react";
import type { ChecklistItem } from "@/server/services/readiness.service";

type Props = {
  storeId: string;
  items: ChecklistItem[];
  onEditHome: () => void;
  onNavigate: (event: { preventDefault(): void }) => void;
};

export function StoreSetup({ storeId, items, onEditHome, onNavigate }: Props) {
  const required = items.filter((item) => item.required);
  const completed = required.filter((item) => item.done).length;
  const next = required.find((item) => !item.done);
  const hasLogo = items.some((item) => item.id === "logo" && item.done);
  const base = `/merchant/${storeId}`;
  const shortcut = "flex w-full items-center gap-2.5 rounded-lg border border-border px-3 py-2.5 text-left text-sm font-medium hover:border-brand hover:bg-brand-soft";
  return (
    <section className="space-y-5 p-4" aria-label="Store setup">
      <div>
        <h2 className="font-display text-lg font-bold">Store setup</h2>
        <p className="mt-1 text-sm text-fg-muted">Give your homepage a look of its own.</p>
        <div className="mt-3 space-y-2">
          <button type="button" onClick={onEditHome} className={shortcut}>
            <LayoutTemplate className="size-4 text-brand" aria-hidden /> Edit homepage
          </button>
          <Link href={`${base}/settings/branding`} onNavigate={onNavigate} className={shortcut}>
            <ImageIcon className="size-4 text-brand" aria-hidden /> {hasLogo ? "Manage store logo" : "Upload store logo"}
          </Link>
        </div>
      </div>
      <div className="border-t border-border pt-4">
        <h3 className="text-sm font-semibold">Launch checklist</h3>
        <p className="mt-1 text-xs text-fg-muted">{completed} of {required.length} required tasks complete</p>
        <progress aria-label="Required launch tasks complete" className="mt-2 block h-1.5 w-full overflow-hidden rounded-full accent-brand" max={required.length} value={completed} />
        {next ? (
          <Link href={`${base}/${next.href}`} onNavigate={onNavigate} className="my-4 flex items-center gap-3 rounded-xl bg-brand-soft p-3 text-brand hover:underline">
            <span className="flex-1"><span className="block text-xs">Next step</span><span className="block text-sm font-semibold">{next.label}</span></span>
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        ) : <p className="my-3 text-sm font-medium text-success">Your store is ready to publish.</p>}
        <ul className="mt-2 divide-y divide-border">
          {required.filter((item) => item !== next).map((item) => (
            <li key={item.id}>
              <Link href={`${base}/${item.href}`} onNavigate={onNavigate} className="flex items-center gap-2.5 py-3 text-sm hover:text-brand">
                {item.done ? <Check className="size-4 shrink-0 text-success" aria-label="Completed" /> : <span className="size-3.5 shrink-0 rounded-full border border-border-strong" />}
                <span className="flex-1">{item.label}</span><ChevronRight className="size-3.5 text-fg-subtle" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
