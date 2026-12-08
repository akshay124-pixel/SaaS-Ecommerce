import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Circle, Package } from "lucide-react";
import { getStore, ONBOARDING_STEPS, type OnboardingStep } from "@/server/services/store.service";
import { getSettings } from "@/server/services/settings.service";
import { getDraft, themeAvailability } from "@/server/services/site.service";
import { launchChecklist } from "@/server/services/readiness.service";
import { listProducts } from "@/server/services/product.service";
import { resolveThemeSettings } from "@/features/themes/settings";
import { getTheme } from "@/features/themes/registry";
import { cn } from "@/lib/ui/cn";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { BusinessSettings, BrandingSettings, ShippingSettings, CodSettings } from "@/components/merchant/settings-forms";
import { ThemeGallery } from "@/components/merchant/themes";
import { OnboardingContinue } from "@/components/merchant/onboarding";
import { PublishButton } from "@/components/merchant/publish";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "Set up your store" };

const STEPS: Record<OnboardingStep, { title: string; intro: string }> = {
  business: { title: "Business details", intro: "Your pickup address is required to publish. It's printed on invoices and used for returns." },
  brand: { title: "Your brand", intro: "Add a logo and pick colours and fonts. You can fine-tune everything later in the website builder." },
  theme: { title: "Choose a theme", intro: "Pick a starting look. Switching later keeps your content." },
  commerce: { title: "Shipping & cash on delivery", intro: "Set what you charge for delivery and your COD limits." },
  product: { title: "Add your first product", intro: "Customers need something to buy: add at least one active product with stock." },
  launch: { title: "Launch", intro: "Finish the required checklist items, then publish your store." },
};

const img = (m: { url?: string | null; assetId?: unknown } | null | undefined) => (m?.url ? { url: m.url, assetId: m.assetId ? String(m.assetId) : null, alt: "" } : null);

export default async function OnboardingPage({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<{ step?: string }> }) {
  const [{ storeId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx(storeId, "store.settings", "/onboarding");
  const [store, settings, draft] = await Promise.all([getStore(ctx), getSettings(ctx), getDraft(ctx)]);
  const done = new Set<string>(store.onboarding?.completedSteps ?? []);
  const firstOpen = ONBOARDING_STEPS.find((s) => !done.has(s)) ?? "launch";
  const step = (ONBOARDING_STEPS as readonly string[]).includes(sp.step ?? "") ? (sp.step as OnboardingStep) : firstOpen;
  const idx = ONBOARDING_STEPS.indexOf(step);
  const next = ONBOARDING_STEPS[idx + 1] ?? null;
  const base = `/merchant/${storeId}`;
  const b = settings.business ?? {};
  const a = b.address;

  let body: React.ReactNode = null;
  if (step === "business") {
    body = <BusinessSettings storeId={storeId} initial={{ legalName: b.legalName ?? "", gstin: b.gstin ?? "", supportEmail: b.supportEmail ?? store.email ?? "", supportPhone: b.supportPhone ?? store.phone ?? "", whatsapp: b.whatsapp ?? "", invoicePrefix: b.invoicePrefix ?? "INV", address: a ? { name: a.name ?? "", phone: a.phone ?? "", line1: a.line1 ?? "", line2: a.line2 ?? "", landmark: a.landmark ?? "", city: a.city ?? "", state: a.state ?? "", pincode: a.pincode ?? "" } : null }} />;
  } else if (step === "brand") {
    const t = resolveThemeSettings(getTheme(draft.themeId).defaults, draft.themeSettings);
    body = <BrandingSettings storeId={storeId} initial={{ logo: img(store.logo), favicon: img(store.favicon), description: store.description ?? "", primary: t.colors.primary, secondary: t.colors.secondary, headingFont: t.typography.headingFont, bodyFont: t.typography.bodyFont }} />;
  } else if (step === "theme") {
    const themes = await themeAvailability(storeId);
    body = <ThemeGallery storeId={storeId} themes={themes.filter((t) => t.enabled)} current={draft.themeId} canEdit={ctx.permissions.has("builder.edit")} />;
  } else if (step === "commerce") {
    const sh = settings.shipping;
    const c = settings.cod;
    body = (
      <>
        <ShippingSettings storeId={storeId} initial={{ flatRate: sh.flatRate ?? 0, freeAbove: sh.freeAbove ?? null, processingDays: sh.processingDays ?? 2, deliveryDaysMin: sh.deliveryDaysMin ?? 3, deliveryDaysMax: sh.deliveryDaysMax ?? 7, serviceability: sh.serviceability ?? "ALL_INDIA", pincodePrefixes: sh.pincodePrefixes ?? [], states: sh.states ?? [], zones: (sh.zones ?? []).map((z: { name?: string | null; states?: string[]; rate?: number | null; freeAbove?: number | null }) => ({ name: z.name ?? "", states: z.states ?? [], rate: z.rate ?? 0, freeAbove: z.freeAbove ?? null })) }} />
        <CodSettings storeId={storeId} initial={{ enabled: c.enabled !== false, minOrder: c.minOrder ?? 0, maxOrder: c.maxOrder ?? 5000000, fee: c.fee ?? 0 }} />
      </>
    );
  } else if (step === "product") {
    const products = await listProducts(ctx, { page: 1 });
    body = (
      <Card>
        <CardBody className="flex flex-col items-center gap-3 py-10 text-center">
          <Package className="size-8 text-fg-subtle" aria-hidden />
          <p className="font-medium">{products.total ? `You have ${products.total} product${products.total === 1 ? "" : "s"}.` : "No products yet."}</p>
          <div className="flex gap-2">
            <Button asChild>
              <Link href={`${base}/products/new`}>Add a product</Link>
            </Button>
            {products.total ? (
              <Button asChild variant="outline">
                <Link href={`${base}/products`}>View products</Link>
              </Button>
            ) : null}
          </div>
        </CardBody>
      </Card>
    );
  } else {
    const checklist = await launchChecklist(ctx);
    body = (
      <Card>
        <ul className="divide-y divide-border">
          {checklist.items.map((i) => (
            <li key={i.id}>
              <Link href={`${base}/${i.href}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2/50">
                {i.done ? <CheckCircle2 className="size-5 text-success" aria-label="Done" /> : <Circle className="size-5 text-fg-subtle" aria-label="Not done" />}
                <span className={cn("flex-1 text-sm", i.done ? "text-fg-muted line-through" : "font-medium")}>{i.label}</span>
                {i.required && !i.done ? <span className="text-xs text-warning">Required</span> : null}
              </Link>
            </li>
          ))}
        </ul>
        <CardBody className="flex flex-wrap items-center justify-between gap-3 border-t border-border">
          <p className="text-sm text-fg-muted">{checklist.readyToPublish ? "Everything required is done." : "Complete the required items to publish."}</p>
          {ctx.permissions.has("store.publish") ? <PublishButton storeId={storeId} firstPublish={store.status !== "PUBLISHED"} hasChanges={draft.revision !== draft.lastPublishedRevision} disabled={store.status !== "PUBLISHED" && !checklist.readyToPublish} /> : null}
        </CardBody>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-sm text-fg-muted">
          Step {idx + 1} of {ONBOARDING_STEPS.length}
        </p>
        <h1 className="font-display text-2xl font-semibold tracking-tight">{STEPS[step].title}</h1>
        <p className="mt-1 text-sm text-fg-muted">{STEPS[step].intro}</p>
      </div>
      <nav aria-label="Setup steps" className="flex gap-1.5 overflow-x-auto">
        {ONBOARDING_STEPS.map((s, i) => (
          <Link key={s} href={`${base}/onboarding?step=${s}`} aria-current={s === step ? "step" : undefined} className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs whitespace-nowrap", s === step ? "border-brand bg-brand-soft font-medium text-brand" : "border-border text-fg-muted hover:text-fg")}>
            {done.has(s) ? <CheckCircle2 className="size-3.5 text-success" aria-hidden /> : <span className="tabular-nums">{i + 1}.</span>}
            {STEPS[s].title}
          </Link>
        ))}
      </nav>
      {body}
      <OnboardingContinue storeId={storeId} step={step} next={next} />
    </div>
  );
}
