import type { Metadata } from "next";
import { getSubscriptionOverview } from "@/server/services/subscription.service";
import { getStore } from "@/server/services/store.service";
import { formatMoney } from "@/lib/money";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader, StatCard, Table } from "@/components/ui/misc";
import { PlanPicker } from "@/components/merchant/manage";
import { fmtDate } from "@/components/merchant/status";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "Billing" };

const STATUS: Record<string, { label: string; tone: "success" | "warning" | "danger" | "info" | "neutral" }> = {
  TRIALING: { label: "Free trial", tone: "info" },
  ACTIVE: { label: "Active", tone: "success" },
  PAST_DUE: { label: "Payment overdue", tone: "warning" },
  EXPIRED: { label: "Expired", tone: "danger" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
  SUSPENDED: { label: "Suspended", tone: "danger" },
};

export default async function BillingPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "store.view", "/billing");
  const [{ sub, ent, usage, plans, billing }, store] = await Promise.all([getSubscriptionOverview(ctx), getStore(ctx)]);
  const tz = store.timezone;
  const st = STATUS[ent.status] ?? { label: ent.status, tone: "neutral" as const };
  const end = ent.status === "TRIALING" ? sub?.trialEndsAt : sub?.currentPeriodEnd;
  const lim = (n: number) => (n < 0 ? "∞" : n.toLocaleString("en-IN"));
  return (
    <div className="space-y-6">
      <PageHeader title="Billing & plan" description="Start Now plans are billed monthly. Payment is collected offline (UPI or bank transfer) and applied by our team." />
      <Card>
        <CardBody className="flex flex-wrap items-center gap-4">
          <div className="flex-1">
            <p className="text-sm text-fg-muted">Current plan</p>
            <p className="font-display text-xl font-semibold">
              {sub?.plan?.name ?? "—"} <Badge tone={st.tone}>{st.label}</Badge>
            </p>
          </div>
          {end ? (
            <p className="text-sm text-fg-muted">
              {ent.status === "TRIALING" ? "Trial ends" : "Renews / expires"} <strong className="text-fg">{fmtDate(end, tz)}</strong>
            </p>
          ) : null}
        </CardBody>
      </Card>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Products" value={`${usage.products} / ${lim(ent.limits.products)}`} />
        <StatCard label="Staff" value={`${usage.staff} / ${lim(ent.limits.staff)}`} />
        <StatCard label="Media storage" value={`${Math.round(usage.storageBytes / 1048576)} MB / ${ent.limits.storageMb < 0 ? "∞" : ent.limits.storageMb >= 1024 ? `${ent.limits.storageMb / 1024} GB` : `${ent.limits.storageMb} MB`}`} />
      </div>
      <section aria-label="Plans" className="space-y-3">
        <h2 className="font-semibold">Plans</h2>
        <PlanPicker
          storeId={storeId}
          canManage={ctx.permissions.has("subscription.manage")}
          pending={sub?.pendingChange?.planCode ? { planCode: sub.pendingChange.planCode, kind: sub.pendingChange.kind ?? "" } : null}
          plans={plans.map((p) => ({
            code: p.code,
            name: p.name,
            description: p.description ?? "",
            priceMonthly: p.priceMonthly,
            limits: { products: (p.limits as { products: number }).products, staff: (p.limits as { staff: number }).staff, storageMb: (p.limits as { storageMb: number }).storageMb },
            current: sub?.plan?.code === p.code,
          }))}
        />
      </section>
      <Card>
        <CardHeader title="Payment history" />
        {billing.length ? (
          <Table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Plan</th>
                <th>Period</th>
                <th>Reference</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {billing.map((b) => (
                <tr key={String(b._id)}>
                  <td>{fmtDate(b.createdAt, tz)}</td>
                  <td>{b.planCode}</td>
                  <td className="text-fg-muted">
                    {b.periodStart ? fmtDate(b.periodStart, tz) : "—"} – {b.periodEnd ? fmtDate(b.periodEnd, tz) : "—"}
                  </td>
                  <td className="text-fg-muted">{b.reference || "—"}</td>
                  <td className="text-right tabular-nums">{formatMoney(b.amount)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <CardBody className="text-sm text-fg-muted">No payments recorded yet.</CardBody>
        )}
      </Card>
    </div>
  );
}
