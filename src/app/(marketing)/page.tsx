import Link from "next/link";
import { ArrowRight, BarChart3, Boxes, Globe2, LayoutTemplate, PackageCheck, Palette, ShieldCheck, Smartphone, Truck, Users, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { THEMES } from "@/features/themes/registry";
import { SECTIONS } from "@/features/builder/sections";
import { ThemeSwatch } from "@/components/platform/theme-swatch";

const FEATURES = [
  { icon: LayoutTemplate, title: "Visual website builder", body: `Drag, drop and edit ${SECTIONS.length} section types. Preview on desktop, tablet and mobile before you publish.` },
  { icon: Palette, title: "Three distinct themes", body: "Editorial, minimal or retail-focused layouts with your colours, fonts and buttons." },
  { icon: Boxes, title: "Products & inventory", body: "Variants, SKUs, stock tracking, low-stock alerts and CSV import/export." },
  { icon: Wallet, title: "Cash on delivery checkout", body: "Server-verified pricing, COD fees and limits, coupons and serviceable PIN codes." },
  { icon: PackageCheck, title: "Order management", body: "Confirm, pack, ship, deliver and record COD collection with a full timeline." },
  { icon: BarChart3, title: "Honest analytics", body: "Booked sales, delivered sales and collected cash kept separate, so you know what is real." },
  { icon: Users, title: "Customers & staff", body: "Customer accounts, order history, and role-based access for your team." },
  { icon: Globe2, title: "Your own domain", body: "Start on a free store URL and connect your own domain when you are ready." },
  { icon: ShieldCheck, title: "Built-in safeguards", body: "Every store's data is isolated. Publishing is versioned so you can roll back anytime." },
];

const STEPS = [
  { title: "Create your store", body: "Sign up, name your store and pick a URL. Takes about two minutes." },
  { title: "Choose a theme & customise", body: "Pick Atelier, Minimal or Market, then make it yours in the visual builder." },
  { title: "Add products", body: "Upload photos, set prices and variants, and track stock." },
  { title: "Publish & take orders", body: "Go live and start receiving cash-on-delivery orders." },
];

export default function HomePage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-border">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_0%,color-mix(in_oklab,var(--brand)_14%,transparent),transparent)]" />
        <div className="container-app relative grid items-center gap-12 py-16 md:py-24 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-fg-muted">
              <Truck className="size-3.5 text-brand" aria-hidden /> Built for cash-on-delivery commerce in India
            </p>
            <h1 className="mt-5 font-display text-4xl leading-[1.08] font-bold tracking-tight text-balance text-fg sm:text-5xl lg:text-[3.4rem]">Your brand&apos;s online store, designed by you and live today.</h1>
            <p className="mt-5 max-w-xl text-lg text-pretty text-fg-muted">CommerceOS gives you a beautiful storefront, a no-code website builder and the tools to manage products, orders and customers in one place. You don&apos;t need a developer.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/register">
                  Start your free trial <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/themes">Explore themes</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-fg-subtle">No card required. Your data stays yours, even if your trial ends.</p>
          </div>
          <BuilderIllustration />
        </div>
      </section>

      <section className="container-app py-20">
        <SectionHeading eyebrow="How it works" title="From idea to open store in four steps" />
        <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-2xl border border-border bg-surface p-6">
              <span className="grid size-8 place-items-center rounded-full bg-brand-soft text-sm font-semibold text-brand">{i + 1}</span>
              <h3 className="mt-4 font-semibold text-fg">{s.title}</h3>
              <p className="mt-1.5 text-sm text-fg-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-border bg-surface py-20">
        <div className="container-app">
          <SectionHeading eyebrow="Everything included" title="The tools a growing store actually needs" />
          <div className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex gap-4">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                  <f.icon className="size-5" aria-hidden />
                </div>
                <div>
                  <h3 className="font-semibold text-fg">{f.title}</h3>
                  <p className="mt-1 text-sm text-fg-muted">{f.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-app py-20">
        <SectionHeading eyebrow="Themes" title="Start from a design that fits your brand" />
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {THEMES.map((t) => (
            <Link key={t.id} href="/themes" className="group overflow-hidden rounded-2xl border border-border bg-surface transition-shadow hover:shadow-pop">
              <ThemeSwatch colors={t.swatch} />
              <div className="p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-fg">{t.name}</h3>
                  {t.premium ? <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">Premium</span> : null}
                </div>
                <p className="mt-1 text-sm text-fg-muted">{t.tagline}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="container-app pb-24">
        <div className="relative overflow-hidden rounded-3xl bg-brand px-8 py-14 text-center text-brand-fg sm:px-16">
          <h2 className="font-display text-3xl font-bold tracking-tight text-balance sm:text-4xl">Ready to open your store?</h2>
          <p className="mx-auto mt-3 max-w-xl text-brand-fg/85">Start a free trial, build your website and publish when it looks right. Upgrade only when you are ready to keep selling.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="bg-brand-fg text-brand hover:bg-brand-fg/90">
              <Link href="/register">Create your store</Link>
            </Button>
            <Button asChild size="lg" variant="ghost" className="text-brand-fg hover:bg-white/10">
              <Link href="/pricing">See pricing</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}

function SectionHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-semibold text-brand">{eyebrow}</p>
      <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-balance text-fg sm:text-4xl">{title}</h2>
    </div>
  );
}

/** Illustration of the builder UI (abstract shapes, no figures or claims). */
function BuilderIllustration() {
  return (
    <div aria-hidden className="relative">
      <div className="rounded-2xl border border-border bg-surface p-2 shadow-pop">
        <div className="flex items-center gap-1.5 border-b border-border px-3 pb-2">
          <span className="size-2.5 rounded-full bg-border-strong" />
          <span className="size-2.5 rounded-full bg-border-strong" />
          <span className="size-2.5 rounded-full bg-border-strong" />
          <div className="mx-auto h-5 w-48 rounded-md bg-surface-2" />
        </div>
        <div className="grid grid-cols-[110px_1fr] gap-2 p-2 sm:grid-cols-[150px_1fr]">
          <div className="space-y-1.5 rounded-lg bg-surface-2 p-2">
            {["Header", "Hero banner", "Featured products", "Image + text", "Newsletter", "Footer"].map((l, i) => (
              <div key={l} className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px] ${i === 2 ? "bg-surface text-fg shadow-card" : "text-fg-muted"}`}>
                <span className="size-1.5 rounded-full bg-current" />
                {l}
              </div>
            ))}
          </div>
          <div className="space-y-2 rounded-lg bg-[#f6f1ea] p-3 dark:bg-[#2a2622]">
            <div className="flex items-center justify-between">
              <div className="h-2.5 w-16 rounded-full bg-[#2c241c]/80 dark:bg-white/70" />
              <div className="h-2 w-20 rounded-full bg-[#2c241c]/30 dark:bg-white/30" />
            </div>
            <div className="flex h-28 items-end rounded-md bg-gradient-to-br from-[#c9a27c] to-[#7d5a3c] p-3 sm:h-36">
              <div className="space-y-1.5">
                <div className="h-3 w-32 rounded-full bg-white/90" />
                <div className="h-2 w-20 rounded-full bg-white/60" />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2 rounded-md outline-2 outline-offset-2 outline-[var(--brand)]">
              {["#e4d5c3", "#d8c4ad", "#cdb59a", "#e9dccd"].map((c) => (
                <div key={c} className="space-y-1">
                  <div className="aspect-[3/4] rounded" style={{ background: c }} />
                  <div className="h-1.5 w-3/4 rounded-full bg-[#2c241c]/40 dark:bg-white/40" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="absolute -bottom-5 -left-4 hidden rounded-xl border border-border bg-surface px-4 py-3 shadow-pop sm:block">
        <div className="flex items-center gap-2 text-xs font-medium text-fg">
          <Smartphone className="size-4 text-brand" /> Mobile preview
        </div>
      </div>
    </div>
  );
}
