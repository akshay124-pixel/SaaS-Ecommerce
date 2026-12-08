import { platformOverview } from "@/server/services/platform.service";
import { formatMoney } from "@/lib/money";
import { PageHeader, StatCard } from "@/components/ui/misc";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { TimeBars } from "@/components/merchant/charts";
import { SUBSCRIPTION_STATUS_LABEL } from "@/features/subscriptions/entitlements";
import type { SubscriptionStatus } from "@/models/platform";
import { adminCtx } from "./_lib";

export const metadata = { title: "Overview" };

/** YYYY-MM-DD for each of the last 30 days in IST (oldest first). */
function last30IstDays(now = new Date()) {
  return Array.from({ length: 30 }, (_, i) => new Date(now.getTime() - (29 - i) * 86400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
}

export default async function AdminOverview() {
  const a = await adminCtx();
  const o = await platformOverview(a);
  // Fill missing days so the chart has a continuous 30-day axis.
  const by = new Map(o.signups.map((s) => [s.date, s.count]));
  const days = last30IstDays().map((d) => ({ date: d, value: by.get(d) ?? 0 }));
  const gb = o.storageBytes / 1024 ** 3;
  return (
    <>
      <PageHeader title="Platform overview" description="Figures come from recorded data: revenue is offline payments recorded by admins; GMV is non-cancelled order value across all stores." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Stores" value={o.stores.total.toLocaleString("en-IN")} hint={`${o.stores.byStatus.PUBLISHED ?? 0} published · ${o.stores.byStatus.SUSPENDED ?? 0} suspended`} />
        <StatCard label="Merchants" value={o.merchants.total.toLocaleString("en-IN")} hint={`${o.merchants.new30} new in 30 days`} />
        <StatCard label="Monthly recurring revenue" value={formatMoney(o.revenue.mrr)} hint="Active and past-due subscriptions at list price" />
        <StatCard label="Payments recorded (30 days)" value={formatMoney(o.revenue.collections30)} hint={`${formatMoney(o.revenue.collectionsAll)} all time`} />
        <StatCard label="GMV (30 days)" value={formatMoney(o.gmv.last30)} hint={`${o.gmv.orders30.toLocaleString("en-IN")} order${o.gmv.orders30 === 1 ? "" : "s"}`} />
        <StatCard label="GMV (all time)" value={formatMoney(o.gmv.all)} hint={`${o.gmv.ordersAll.toLocaleString("en-IN")} order${o.gmv.ordersAll === 1 ? "" : "s"}`} />
        <StatCard label="Media storage" value={gb >= 1 ? `${gb.toFixed(2)} GB` : `${(o.storageBytes / 1024 ** 2).toFixed(1)} MB`} />
        <StatCard label="Draft stores" value={(o.stores.byStatus.DRAFT ?? 0).toLocaleString("en-IN")} hint="Created but never published" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Merchant sign-ups" description="Last 30 days (IST)" />
          <CardBody>
            <TimeBars data={days} kind="count" granularity="day" label="Sign-ups" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Subscriptions" />
          <CardBody>
            <ul className="space-y-2 text-sm">
              {(Object.keys(o.subscriptions) as SubscriptionStatus[]).map((k) => (
                <li key={k} className="flex justify-between">
                  <span className="text-fg-muted">{SUBSCRIPTION_STATUS_LABEL[k]}</span>
                  <span className="font-medium tabular-nums">{o.subscriptions[k]}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
