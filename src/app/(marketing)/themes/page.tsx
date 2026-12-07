import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { ThemeSwatch } from "@/components/platform/theme-swatch";
import { THEMES } from "@/features/themes/registry";
import { FONT_LABELS } from "@/features/themes/settings";

export const metadata: Metadata = { title: "Themes" };

export default function ThemesPage() {
  return (
    <div className="container-app py-16 md:py-24">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-4xl font-bold tracking-tight text-fg sm:text-5xl">Themes built for selling</h1>
        <p className="mt-4 text-lg text-fg-muted">Each theme has its own layouts, typography and product presentation. Change colours, fonts and sections without touching code, and switch themes without losing your products or orders.</p>
      </div>
      <div className="mt-14 space-y-10">
        {THEMES.map((t, i) => (
          <article key={t.id} className="grid items-center gap-8 overflow-hidden rounded-3xl border border-border bg-surface md:grid-cols-2">
            <div className={i % 2 ? "md:order-2" : ""}>
              <ThemeSwatch colors={t.swatch} />
            </div>
            <div className="p-8">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-2xl font-bold text-fg">{t.name}</h2>
                {t.premium ? <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">Premium</span> : <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-medium text-success">All plans</span>}
              </div>
              <p className="mt-1 font-medium text-fg-muted">{t.tagline}</p>
              <p className="mt-4 text-sm text-fg-muted">{t.description}</p>
              <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-fg-subtle">Best for</dt>
                  <dd className="mt-1 text-fg">{t.bestFor.join(", ")}</dd>
                </div>
                <div>
                  <dt className="text-fg-subtle">Typography</dt>
                  <dd className="mt-1 text-fg">
                    {FONT_LABELS[t.defaults.typography.headingFont]} / {FONT_LABELS[t.defaults.typography.bodyFont]}
                  </dd>
                </div>
              </dl>
              <div className="mt-6 flex gap-2">
                {t.swatch.map((c) => (
                  <span key={c} className="size-6 rounded-full border border-border" style={{ background: c }} title={c} />
                ))}
              </div>
              <Button asChild className="mt-7">
                <Link href="/register">Start with {t.name}</Link>
              </Button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
