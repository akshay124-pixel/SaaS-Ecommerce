import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, ExternalLink, Sparkles } from "lucide-react";
import { getStore } from "@/server/services/store.service";
import { launchChecklist } from "@/server/services/readiness.service";
import { getStoreSnapshot, getAnalytics } from "@/server/services/analytics.service";
import { listOrders } from "@/server/services/order.service";
import { getDraft } from "@/server/services/site.service";
import { formatMoney } from "@/lib/money";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatCard, Table, EmptyState } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { PublishButton } from "@/components/merchant/publish";
import { OrderStatusBadge, PaymentStatusBadge, StoreStatusBadge, fmtDateTime } from "@/components/merchant/status";
import { pageCtx, storefrontUrl } from "../../_lib";

export const metadata: Metadata = { title: "Home" };

export default async function MerchantHome({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId);
  const can = (p: Parameters<typeof ctx.permissions.has>[0]) => ctx.permissions.has(p);
  const base = `/merchant/${storeId}`;
  const [store, checklist, snapshot, analytics, recent, draft, url] = await Promise.all([
    getStore(ctx),
    launchChecklist(ctx),
    getStoreSnapshot(ctx),
    can("analytics.view") ? getAnalytics(ctx, { preset: "30d" }) : null,
    can("orders.view") ? listOrders(ctx, { page: 1 }) : null,
    getDraft(ctx),
    storefrontUrl(storeId),
  ]);
  const live = store.status === "PUBLISHED";
  const unpublishedChanges = draft.revision !== draft.lastPublishedRevision;
  const showChecklist = !live || checklist.items.some((i) => i.required && !i.done);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-semibold tracking-tight">{store.name}</h1>
            <StoreStatusBadge status={store.status} />
          </div>
          <p className="mt-1 text-sm text-fg-muted">
            {live ? (
              <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-fg hover:underline">
                {url.replace(/^https?:\/\//, "")} <ExternalLink className="size-3.5" />
              </a>
            ) : (
              "Your store is private until you publish it."
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can("builder.edit") ? (
            <Button asChild variant="outline">
              <Link href={`${base}/builder`}>Edit website</Link>
            </Button>
          ) : null}
          {can("store.publish") && store.status !== "SUSPENDED" ? <PublishButton storeId={storeId} firstPublish={!live} hasChanges={unpublishedChanges} disabled={!live && !checklist.readyToPublish} /> : null}
        </div>
      </div>

      {!store.onboarding?.completedAt && can("store.settings") ? (
        <Card className="flex flex-col gap-3 bg-brand-soft/60 p-5 sm:flex-row sm:items-center">
          <Sparkles className="size-5 text-brand" aria-hidden />
          <div className="flex-1">
            <p className="font-medium">Finish setting up your store</p>
            <p className="text-sm text-fg-muted">A short guided setup: branding, theme, shipping and your first product.</p>
          </div>
          <Button asChild>
            <Link href={`${base}/onboarding`}>
              Continue setup <ArrowRight />
            </Link>
          </Button>
        </Card>
      ) : null}

      {showChecklist ? (
        <Card>
          <CardHeader
            title="Launch checklist"
            description={checklist.readyToPublish ? "All required steps are done. You can publish whenever you're ready." : "Complete the required steps to publish your store."}
            action={<Badge tone={checklist.readyToPublish ? "success" : "neutral"}>{checklist.completed} of {checklist.items.length} done</Badge>}
          />
          <ul className="divide-y divide-border">
            {checklist.items.map((i) => (
              <li key={i.id}>
                <Link href={`${base}/${i.href}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2/50">
                  {i.done ? <CheckCircle2 className="size-5 shrink-0 text-success" aria-label="Done" /> : <Circle className="size-5 shrink-0 text-fg-subtle" aria-label="Not done" />}
                  <span className="min-w-0 flex-1">
                    <span className={i.done ? "text-sm text-fg-muted line-through" : "text-sm font-medium"}>{i.label}</span>
                    {!i.done ? <span className="block text-xs text-fg-muted">{i.hint}</span> : null}
                  </span>
                  {i.required && !i.done ? <Badge tone="warning">Required</Badge> : null}
                  <ArrowRight className="size-4 text-fg-subtle" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {analytics ? (
        <section aria-label="Last 30 days" className="space-y-2">
          <div className="flex items-end justify-between">
            <h2 className="text-sm font-medium text-fg-muted">Last 30 days</h2>
            <Link href={`${base}/analytics`} className="text-sm text-brand hover:underline">
              View analytics
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Gross order value" value={formatMoney(analytics.current.grossOrderValue)} delta={analytics.compare.grossOrderValue} hint="vs previous 30 days" />
            <StatCard label="Orders" value={analytics.current.orders} delta={analytics.compare.orders} hint="vs previous 30 days" />
            <StatCard label="COD collected" value={formatMoney(analytics.current.codCollected)} delta={analytics.compare.codCollected} hint="cash recorded" />
            <StatCard label="Average order value" value={formatMoney(analytics.current.aov)} delta={analytics.compare.aov} />
          </div>
        </section>
      ) : null}

      <section aria-label="Needs attention" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AttentionCard href={`${base}/orders?status=open`} label="Orders to fulfil" value={snapshot.pendingOrders} show={can("orders.view")} />
        <AttentionCard href={`${base}/orders?status=RETURN_REQUESTED`} label="Return requests" value={snapshot.returnRequests} show={can("orders.view")} />
        <AttentionCard href={`${base}/orders?payment=PENDING`} label="COD to collect" value={formatMoney(snapshot.outstandingCod)} sub={`${snapshot.outstandingCodOrders} order(s)`} show={can("orders.view")} />
        <AttentionCard href={`${base}/inventory?filter=low`} label="Low / out of stock" value={`${snapshot.lowStockVariants} / ${snapshot.outOfStockVariants}`} sub="variants" show={can("products.view")} />
      </section>

      {recent ? (
        <Card>
          <CardHeader
            title="Recent orders"
            action={
              <Button asChild variant="ghost" size="sm">
                <Link href={`${base}/orders`}>View all</Link>
              </Button>
            }
          />
          {recent.items.length ? (
            <Table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Status</th>
                  <th>Payment</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {recent.items.slice(0, 6).map((o) => (
                  <tr key={String(o._id)}>
                    <td>
                      <Link href={`${base}/orders/${String(o._id)}`} className="font-medium text-brand hover:underline">
                        #{o.number}
                      </Link>
                      <span className="block text-xs text-fg-muted">{fmtDateTime(o.placedAt, store.timezone)}</span>
                    </td>
                    <td>{o.shippingAddress?.name}</td>
                    <td>
                      <OrderStatusBadge status={o.status} />
                    </td>
                    <td>
                      <PaymentStatusBadge status={o.paymentStatus} />
                    </td>
                    <td className="text-right tabular-nums">{formatMoney(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <CardBody>
              <EmptyState title="No orders yet" description={live ? "Share your store link to get your first order." : "Orders will appear here once your store is live."} />
            </CardBody>
          )}
        </Card>
      ) : null}
    </div>
  );
}

function AttentionCard({ href, label, value, sub, show }: { href: string; label: string; value: React.ReactNode; sub?: string; show: boolean }) {
  if (!show) return null;
  return (
    <Link href={href} className="rounded-xl border border-border bg-surface p-4 shadow-card transition-colors hover:border-border-strong">
      <p className="text-[13px] font-medium text-fg-muted">{label}</p>
      <p className="mt-1.5 font-display text-xl font-semibold tabular-nums">{value}</p>
      {sub ? <p className="text-xs text-fg-subtle">{sub}</p> : null}
    </Link>
  );
}
