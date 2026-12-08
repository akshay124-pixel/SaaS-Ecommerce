import { storeDetailAdmin, listPlansAdmin } from "@/server/services/platform.service";
import { effectiveStatus } from "@/features/subscriptions/entitlements";
import type { SubscriptionStatus } from "@/models/platform";
import { formatMoney } from "@/lib/money";
import { env } from "@/lib/env";
import { PageHeader, DescriptionList, Table, StatCard } from "@/components/ui/misc";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { StoreStatusBadge, SubStatusBadge } from "@/components/admin/status";
import { StoreLifecycle, SubscriptionActions } from "@/components/admin/store-actions";
import { adminCtx, fmtDate, fmtDateTime, nf } from "../../_lib";

export const metadata = { title: "Store" };

const METHOD: Record<string, string> = { OFFLINE_UPI: "UPI", OFFLINE_BANK: "Bank transfer", OFFLINE_CASH: "Cash", OFFLINE_OTHER: "Other" };

export default async function AdminStoreDetail({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const a = await adminCtx();
  const [d, plans] = await Promise.all([storeDetailAdmin(a, storeId).catch(nf), listPlansAdmin()]);
  const s = d.store;
  const sub = d.sub;
  const subStatus = sub ? effectiveStatus({ status: sub.status as SubscriptionStatus, trialEndsAt: sub.trialEndsAt ?? null, currentPeriodEnd: sub.currentPeriodEnd ?? null, graceEndsAt: sub.graceEndsAt ?? null }) : null;
  return (
    <>
      <PageHeader
        back={{ href: "/admin/stores", label: "Stores" }}
        title={
          <span className="flex items-center gap-3">
            {s.name} <StoreStatusBadge status={s.status} />
          </span>
        }
        description={`${env.APP_URL}/store/${s.slug}`}
        actions={s.status !== "ARCHIVED" ? <StoreLifecycle storeId={storeId} suspended={s.status === "SUSPENDED"} /> : null}
      />
      {s.status === "SUSPENDED" && s.suspendedReason ? <Alert tone="danger">Suspended: {s.suspendedReason}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Orders" value={d.orders.n.toLocaleString("en-IN")} />
        <StatCard label="GMV" value={formatMoney(d.orders.gmv)} hint="Excludes cancelled orders" />
        <StatCard label="Products" value={d.products.toLocaleString("en-IN")} />
        <StatCard label="Team members" value={d.members} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Store & owner" />
          <CardBody>
            <DescriptionList
              items={[
                { label: "Owner", value: d.owner ? `${d.owner.name} (${d.owner.email})` : "—" },
                { label: "Owner account", value: d.owner?.status ?? "—" },
                { label: "Category", value: s.category ?? "—" },
                { label: "Store email", value: s.email ?? "—" },
                { label: "Phone", value: s.phone ?? "—" },
                { label: "Created", value: fmtDate(s.createdAt) },
                { label: "Demo store", value: s.isDemo ? "Yes" : "No" },
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Subscription" />
          <CardBody className="space-y-4">
            <DescriptionList
              items={[
                { label: "Plan", value: sub ? `${sub.plan.name} · ${formatMoney(sub.plan.priceMonthly)}/month` : "—" },
                { label: "Status", value: <SubStatusBadge status={subStatus} /> },
                { label: "Trial ends", value: fmtDate(sub?.trialEndsAt) },
                { label: "Paid until", value: fmtDate(sub?.currentPeriodEnd) },
                { label: "Grace ends", value: fmtDate(sub?.graceEndsAt) },
                { label: "Requested change", value: sub?.pendingChange?.planCode ? `${sub.pendingChange.kind === "DOWNGRADE" ? "Downgrade" : "Upgrade"} to ${sub.pendingChange.planCode} (${fmtDate(sub.pendingChange.requestedAt)})${sub.pendingChange.note ? `: “${sub.pendingChange.note}”` : ""}` : "None" },
              ]}
            />
            {sub ? <SubscriptionActions storeId={storeId} plans={plans.filter((p) => p.status !== "ARCHIVED").map((p) => ({ code: p.code, name: p.name, priceMonthly: p.priceMonthly }))} currentPlan={sub.plan.code} requestedPlan={sub.pendingChange?.planCode ?? null} trialing={subStatus === "TRIALING" || subStatus === "EXPIRED"} /> : null}
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title="Payments" />
        {d.billing.length ? (
          <Table>
            <thead>
              <tr>
                <th>Recorded</th>
                <th>Plan</th>
                <th>Period</th>
                <th>Method</th>
                <th>Reference</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {d.billing.map((b) => (
                <tr key={String(b._id)}>
                  <td>{fmtDate(b.createdAt)}</td>
                  <td>{b.planCode}</td>
                  <td className="whitespace-nowrap">
                    {fmtDate(b.periodStart)} – {fmtDate(b.periodEnd)}
                  </td>
                  <td>{METHOD[b.method] ?? b.method}</td>
                  <td className="font-mono text-xs">{b.reference}</td>
                  <td className="text-right tabular-nums">{formatMoney(b.amount)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <CardBody className="text-sm text-fg-muted">No payments recorded.</CardBody>
        )}
      </Card>
      <Card>
        <CardHeader title="Recent activity" description="Latest 25 audit entries for this store" />
        {d.audits.length ? (
          <Table>
            <thead>
              <tr>
                <th>When</th>
                <th>Action</th>
                <th>Actor</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {d.audits.map((l) => (
                <tr key={String(l._id)}>
                  <td className="whitespace-nowrap">{fmtDateTime(l.createdAt)}</td>
                  <td className="font-mono text-xs">{l.action}</td>
                  <td>{l.actorType}</td>
                  <td className="max-w-sm truncate">{l.reason ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <CardBody className="text-sm text-fg-muted">No activity yet.</CardBody>
        )}
      </Card>
    </>
  );
}
