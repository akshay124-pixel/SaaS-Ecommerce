import Link from "next/link";
import type { Metadata } from "next";
import { Check, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import { listActivePlans } from "@/server/services/subscription.service";
import { ensureDefaultPlans } from "@/server/services/entitlement.service";
import { getPlatformSettings } from "@/server/services/auth.service";
import { cn } from "@/lib/ui/cn";

export const metadata: Metadata = { title: "Pricing" };

const FEATURE_ROWS: [string, string][] = [
  ["customDomain", "Connect your own domain"],
  ["premiumThemes", "Premium themes (Atelier)"],
  ["advancedAnalytics", "Advanced analytics & exports"],
  ["staffAccounts", "Staff accounts with roles"],
  ["csvImport", "CSV product import/export"],
  ["advancedBuilder", "Advanced builder sections"],
];

const limit = (n: number, unit = "") => (n < 0 ? "Unlimited" : `${n.toLocaleString("en-IN")}${unit}`);

export default async function PricingPage() {
  await ensureDefaultPlans();
  const [plans, settings] = await Promise.all([listActivePlans(), getPlatformSettings()]);
  return (
    <div className="container-app py-16 md:py-24">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-4xl font-bold tracking-tight text-fg sm:text-5xl">Simple monthly plans</h1>
        <p className="mt-4 text-lg text-fg-muted">
          Every store starts with a {settings.trialDays}-day free trial. Prices are per store, per month, in Indian Rupees.
        </p>
      </div>
      <div className={cn("mx-auto mt-14 grid max-w-6xl gap-6", plans.length >= 3 ? "lg:grid-cols-3" : "md:grid-cols-2")}>
        {plans.map((p) => {
          const highlight = p.isDefaultTrialPlan;
          const features = p.features as Record<string, boolean>;
          return (
            <div key={p.code} className={cn("flex flex-col rounded-2xl border bg-surface p-7", highlight ? "border-brand shadow-pop ring-1 ring-brand" : "border-border")}>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-fg">{p.name}</h2>
                {highlight ? <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand">Trial plan</span> : null}
              </div>
              <p className="mt-1 min-h-10 text-sm text-fg-muted">{p.description}</p>
              <p className="mt-5 flex items-baseline gap-1">
                <span className="font-display text-4xl font-bold tracking-tight text-fg">{formatMoney(p.priceMonthly)}</span>
                <span className="text-sm text-fg-muted">/ month</span>
              </p>
              <Button asChild className="mt-6" variant={highlight ? "primary" : "outline"}>
                <Link href="/register">Start free trial</Link>
              </Button>
              <ul className="mt-7 space-y-2.5 text-sm">
                <li className="flex gap-2"><Check className="size-4 shrink-0 text-success" aria-hidden />{limit(p.limits.products)} products</li>
                <li className="flex gap-2"><Check className="size-4 shrink-0 text-success" aria-hidden />{limit(p.limits.pages)} website pages</li>
                <li className="flex gap-2"><Check className="size-4 shrink-0 text-success" aria-hidden />{p.limits.storageMb < 0 ? "Unlimited" : `${(p.limits.storageMb / 1024).toLocaleString("en-IN", { maximumFractionDigits: 1 })} GB`} media storage</li>
                <li className="flex gap-2"><Check className="size-4 shrink-0 text-success" aria-hidden />{p.limits.staff === 0 ? "Owner account only" : `${limit(p.limits.staff)} staff accounts`}</li>
                {FEATURE_ROWS.map(([key, label]) => (
                  <li key={key} className={cn("flex gap-2", !features[key] && "text-fg-subtle")}>
                    {features[key] ? <Check className="size-4 shrink-0 text-success" aria-label="Included" /> : <Minus className="size-4 shrink-0" aria-label="Not included" />}
                    {label}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <div className="mx-auto mt-16 max-w-3xl space-y-6 text-sm text-fg-muted">
        <h2 className="text-lg font-semibold text-fg">Billing questions</h2>
        <Faq q="How do I pay for my plan?" a="Plans are currently activated after a verified bank transfer or UPI payment, recorded by our team. Online card and UPI checkout is planned. You will always see your plan status in your dashboard." />
        <Faq q="What happens when my trial ends?" a="Your store stops accepting new orders until you choose a plan. Your products, orders, customers and website are kept safe." />
        <Faq q="Are there transaction fees?" a="CommerceOS does not charge a commission on your cash-on-delivery orders." />
        <Faq q="Can I change plans later?" a="Yes. Upgrades take effect once payment is confirmed. Before a downgrade, we check that your store fits the new plan's limits; nothing is deleted automatically." />
      </div>
    </div>
  );
}

function Faq({ q, a }: { q: string; a: string }) {
  return (
    <div>
      <h3 className="font-medium text-fg">{q}</h3>
      <p className="mt-1">{a}</p>
    </div>
  );
}
