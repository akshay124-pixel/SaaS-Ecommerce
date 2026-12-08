import Link from "next/link";
import { listBillingAdmin } from "@/server/services/subscription.service";
import { formatMoney } from "@/lib/money";
import { PageHeader, Table } from "@/components/ui/misc";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SubStatusBadge } from "@/components/admin/status";
import { adminCtx, fmtDate } from "../_lib";

export const metadata = { title: "Billing" };

export default async function AdminBilling() {
  const a = await adminCtx();
  const b = await listBillingAdmin(a);
  return (
    <>
      <PageHeader title="Billing" description="Subscriptions are paid offline. Confirm the money has arrived, then record the payment on the store to activate the plan." />
      <Card>
        <CardHeader title="Plan change requests" description={`${b.pending.length} waiting`} />
        {b.pending.length ? (
          <Table>
            <thead>
              <tr>
                <th>Store</th>
                <th>Current</th>
                <th>Requested</th>
                <th>Requested on</th>
                <th>Note</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {b.pending.map((p) => (
                <tr key={p.storeId}>
                  <td className="font-medium">{p.storeName}</td>
                  <td>
                    {p.currentPlan} <SubStatusBadge status={p.status} />
                  </td>
                  <td>
                    {p.requestedPlan} <Badge tone={p.kind === "UPGRADE" ? "brand" : "neutral"}>{p.kind === "UPGRADE" ? "Upgrade" : "Downgrade"}</Badge>
                  </td>
                  <td className="whitespace-nowrap">{fmtDate(p.requestedAt)}</td>
                  <td className="max-w-xs truncate">{p.note || "—"}</td>
                  <td className="text-right">
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/admin/stores/${p.storeId}`}>Review</Link>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <CardBody className="text-sm text-fg-muted">No pending requests.</CardBody>
        )}
      </Card>
      <Card>
        <CardHeader title="Recent payments" description="Latest 50 recorded payments" />
        {b.records.length ? (
          <Table>
            <thead>
              <tr>
                <th>Recorded</th>
                <th>Store</th>
                <th>Plan</th>
                <th>Period</th>
                <th>Reference</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {b.records.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">{fmtDate(r.createdAt)}</td>
                  <td>
                    <Link className="hover:underline" href={`/admin/stores/${r.storeId}`}>
                      {r.storeName}
                    </Link>
                  </td>
                  <td>{r.planCode}</td>
                  <td className="whitespace-nowrap">
                    {fmtDate(r.periodStart)} – {fmtDate(r.periodEnd)}
                  </td>
                  <td className="font-mono text-xs">{r.reference}</td>
                  <td className="text-right tabular-nums">{formatMoney(r.amount)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <CardBody className="text-sm text-fg-muted">No payments recorded yet.</CardBody>
        )}
      </Card>
    </>
  );
}
