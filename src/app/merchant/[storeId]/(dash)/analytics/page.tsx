import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { getAnalytics } from "@/server/services/analytics.service";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/ui/cn";
import { ORDER_STATUS_LABEL } from "@/features/orders/state";
import type { OrderStatus } from "@/models/commerce";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader, StatCard } from "@/components/ui/misc";
import { TimeBars } from "@/components/merchant/charts";
import { pageCtx, withQuery } from "../../../_lib";

export const metadata: Metadata = { title: "Analytics" };

const PRESETS = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "12m", label: "12 months" },
];

export default async function AnalyticsPage({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<{ preset?: string; from?: string; to?: string }> }) {
  const [{ storeId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx(storeId, "analytics.view", "/analytics");
  const custom = Boolean(sp.from && sp.to);
  const preset = custom ? undefined : PRESETS.some((p) => p.value === sp.preset) ? sp.preset : "30d";
  const a = await getAnalytics(ctx, custom ? { from: sp.from, to: sp.to } : { preset });
  const c = a.current;
  const d = a.compare;
  const base = `/merchant/${storeId}/analytics`;
  const vs = `vs ${a.range.prevFrom} – ${a.range.prevTo}`;
  const exportQs = custom ? `from=${sp.from}&to=${sp.to}` : `preset=${preset}`;
  const empty = c.orders === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description={`${a.range.from} to ${a.range.to} · ${a.range.timezone}`}
        actions={
          ctx.permissions.has("exports") ? (
            <Button asChild variant="outline">
              <a href={`/api/merchant/${storeId}/export/analytics?${exportQs}`}>
                <Download /> Export CSV
              </a>
            </Button>
          ) : null
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Date range" className="flex gap-1 rounded-lg bg-surface-2 p-1">
          {PRESETS.map((p) => (
            <Link key={p.value} href={withQuery(base, { preset: p.value })} aria-current={preset === p.value ? "page" : undefined} className={cn("rounded-md px-3 py-1 text-sm", preset === p.value ? "bg-surface font-medium shadow-sm" : "text-fg-muted hover:text-fg")}>
              {p.label}
            </Link>
          ))}
        </nav>
        <form method="get" className="flex flex-wrap items-center gap-2">
          <Input type="date" name="from" defaultValue={a.range.from} className="w-auto" aria-label="From date" required />
          <span className="text-sm text-fg-muted">to</span>
          <Input type="date" name="to" defaultValue={a.range.to} className="w-auto" aria-label="To date" required />
          <Button type="submit" variant={custom ? "secondary" : "outline"}>
            Apply
          </Button>
        </form>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Gross order value" value={formatMoney(c.grossOrderValue)} delta={d.grossOrderValue} hint={vs} />
        <StatCard label="Orders" value={c.orders} delta={d.orders} hint={`${c.cancelled} cancelled`} />
        <StatCard label="Average order value" value={formatMoney(c.aov)} delta={d.aov} />
        <StatCard label="New customers" value={c.newCustomers} delta={d.newCustomers} />
        <StatCard label="Delivered sales" value={formatMoney(c.deliveredSales)} delta={d.deliveredSales} hint={`${c.delivered} delivered`} />
        <StatCard label="COD collected" value={formatMoney(c.codCollected)} delta={d.codCollected} hint="Cash recorded" />
        <StatCard label="Net cash" value={formatMoney(c.netCash)} hint={`After ${formatMoney(c.refunds)} refunds`} />
        <StatCard label="Cancel / return rate" value={`${c.cancellationRate}% / ${c.returnRate}%`} />
      </div>
      <p className="text-xs text-fg-muted">Gross order value counts orders placed in the period, excluding cancellations. COD collected counts cash you recorded in the period, which can lag delivery.</p>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Gross order value" description={`Per ${a.range.granularity}`} />
          <CardBody>{empty ? <EmptyChart /> : <TimeBars data={a.series.map((s) => ({ date: s.date, value: s.sales }))} kind="money" granularity={a.range.granularity} label="Order value" />}</CardBody>
        </Card>
        <Card>
          <CardHeader title="Orders" description={`Per ${a.range.granularity}`} />
          <CardBody>{empty ? <EmptyChart /> : <TimeBars data={a.series.map((s) => ({ date: s.date, value: s.orders }))} kind="count" granularity={a.range.granularity} label="Orders" />}</CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Breakdown title="Top products" rows={a.topProducts.map((p) => ({ name: p.name, value: p.revenue, sub: `${p.qty} sold` }))} />
        <Breakdown title="Sales by category" rows={a.byCategory.map((p) => ({ name: p.name, value: p.revenue, sub: `${p.qty} sold` }))} />
        <Breakdown title="Top states" rows={a.byState.map((p) => ({ name: p.name, value: p.revenue, sub: `${p.orders} order${p.orders === 1 ? "" : "s"}` }))} />
        <Breakdown title="Top cities" rows={a.byCity.map((p) => ({ name: p.name, value: p.revenue, sub: `${p.orders} order${p.orders === 1 ? "" : "s"}` }))} />
        <Card>
          <CardHeader title="Order status mix" description="Orders placed in this period, by current status" />
          <CardBody>
            {a.statusMix.length ? (
              <ul className="space-y-1.5 text-sm">
                {[...a.statusMix].sort((x, y) => y.count - x.count).map((s) => (
                  <li key={s.status} className="flex justify-between">
                    <span>{ORDER_STATUS_LABEL[s.status as OrderStatus] ?? s.status}</span>
                    <span className="tabular-nums">{s.count}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-fg-muted">No orders in this period.</p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Discount codes" />
          <CardBody>
            {a.coupons.length ? (
              <ul className="space-y-1.5 text-sm">
                {a.coupons.map((cp) => (
                  <li key={cp.code} className="flex justify-between gap-3">
                    <span className="font-mono">{cp.code}</span>
                    <span className="text-fg-muted tabular-nums">
                      {cp.uses} uses · {formatMoney(cp.discount)} off
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-fg-muted">No codes used in this period.</p>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function EmptyChart() {
  return <div className="grid h-56 place-items-center text-sm text-fg-muted">No orders in this period.</div>;
}

/** Ranked list with an inline magnitude bar (single hue; the value is always printed). */
function Breakdown({ title, rows }: { title: string; rows: { name: string; value: number; sub: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody>
        {rows.length ? (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.name} className="text-sm">
                <div className="flex justify-between gap-3">
                  <span className="truncate">{r.name}</span>
                  <span className="shrink-0 tabular-nums">
                    {formatMoney(r.value)} <span className="text-xs text-fg-muted">· {r.sub}</span>
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-surface-2" aria-hidden>
                  <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">No sales in this period.</p>
        )}
      </CardBody>
    </Card>
  );
}
