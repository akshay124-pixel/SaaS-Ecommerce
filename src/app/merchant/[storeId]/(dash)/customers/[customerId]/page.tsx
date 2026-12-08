import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppError } from "@/lib/errors";
import { formatMoney } from "@/lib/money";
import { getCustomerDetail } from "@/server/services/customer.service";
import { getStore } from "@/server/services/store.service";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader, StatCard, Table, DescriptionList } from "@/components/ui/misc";
import { OrderStatusBadge, PaymentStatusBadge, fmtDate } from "@/components/merchant/status";
import { CustomerAdminForm } from "@/components/merchant/customer-admin";
import { pageCtx } from "../../../../_lib";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({ params }: { params: Promise<{ storeId: string; customerId: string }> }) {
  const { storeId, customerId } = await params;
  const ctx = await pageCtx(storeId, "customers.view", `/customers/${customerId}`);
  const [{ customer: c, orders }, store] = await Promise.all([
    getCustomerDetail(ctx, customerId).catch((e) => {
      if (e instanceof AppError && ["NOT_FOUND", "VALIDATION", "BAD_REQUEST"].includes(e.code)) notFound();
      throw e;
    }),
    getStore(ctx),
  ]);
  const base = `/merchant/${storeId}`;
  const tz = store.timezone;
  return (
    <div className="space-y-6">
      <PageHeader title={c.name || c.email} description={`${c.registered ? "Customer account" : "Guest customer"} since ${fmtDate(c.createdAt, tz)}`} back={{ href: `${base}/customers`, label: "Customers" }} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Orders" value={c.ordersCount ?? 0} />
        <StatCard label="Total spent" value={formatMoney(c.totalSpent ?? 0)} hint="Excludes cancelled orders" />
        <StatCard label="Average order" value={formatMoney(c.ordersCount ? Math.round((c.totalSpent ?? 0) / c.ordersCount) : 0)} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader title="Orders" />
          {orders.length ? (
            <Table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Payment</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={String(o._id)}>
                    <td>
                      {ctx.permissions.has("orders.view") ? (
                        <Link href={`${base}/orders/${String(o._id)}`} className="font-medium text-brand hover:underline">
                          #{o.number}
                        </Link>
                      ) : (
                        `#${o.number}`
                      )}
                    </td>
                    <td className="text-fg-muted">{fmtDate(o.placedAt, tz)}</td>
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
            <CardBody className="text-sm text-fg-muted">No orders yet.</CardBody>
          )}
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Contact" />
            <CardBody>
              <DescriptionList
                items={[
                  { label: "Email", value: <a className="break-all text-brand hover:underline" href={`mailto:${c.email}`}>{c.email}</a> },
                  { label: "Phone", value: c.phone || "—" },
                  { label: "Marketing", value: c.acceptsMarketing ? "Subscribed" : "Not subscribed" },
                ]}
              />
              {c.addresses?.length ? (
                <div className="mt-4 space-y-2 text-sm">
                  <p className="font-medium">Saved addresses</p>
                  {c.addresses.map((a: { _id?: unknown; line1?: string | null; city?: string | null; state?: string | null; pincode?: string | null }) => (
                    <p key={String(a._id)} className="text-fg-muted">
                      {a.line1}, {a.city}, {a.state} {a.pincode}
                    </p>
                  ))}
                </div>
              ) : null}
            </CardBody>
          </Card>
          {ctx.permissions.has("customers.edit") ? (
            <Card>
              <CardHeader title="Notes & access" />
              <CardBody>
                <CustomerAdminForm storeId={storeId} customerId={customerId} notes={c.notes ?? ""} status={c.status as "ACTIVE" | "SUSPENDED"} registered={!!c.registered} />
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
