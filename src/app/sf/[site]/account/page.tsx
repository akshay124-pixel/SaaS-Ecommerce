import type { Metadata } from "next";
import Link from "next/link";
import { getCustomerProfile } from "@/server/services/customer.service";
import { listCustomerOrders } from "@/server/services/order.service";
import { ORDER_STATUS_LABEL } from "@/features/orders/state";
import type { OrderStatus } from "@/models/commerce";
import { formatMoney } from "@/lib/money";
import { AccountShell } from "@/components/storefront/account-shell";
import { ProfileForm, PasswordForm } from "@/components/storefront/commerce";
import { requireCustomerPage, privateMeta } from "../_lib";

export const metadata: Metadata = { title: "Your account", ...privateMeta };

export default async function AccountPage({ params }: { params: Promise<{ site: string }> }) {
  const { site } = await params;
  const { store, ctx, base, customer } = await requireCustomerPage(site, "/account");
  const [profile, orders] = await Promise.all([getCustomerProfile(store.id, customer.id), listCustomerOrders(store.id, customer.id, 1)]);
  const style = ctx.theme.buttons.style;
  return (
    <AccountShell base={base} active="/account" title="Your account" name={customer.name}>
      <div className="space-y-12">
        <section aria-labelledby="acc-recent">
          <div className="mb-3 flex items-end justify-between">
            <h2 id="acc-recent" className="font-sf-heading text-[1.25em]">
              Recent orders
            </h2>
            {orders.length ? (
              <Link href={`${base}/account/orders`} className="text-[0.9em] underline-offset-4 hover:underline">
                View all
              </Link>
            ) : null}
          </div>
          {orders.length ? (
            <ul className="divide-y divide-sf-border border-y border-sf-border">
              {orders.slice(0, 3).map((o) => (
                <li key={String(o._id)}>
                  <Link href={`${base}/account/orders/${String(o._id)}`} className="flex items-center justify-between gap-4 py-3 hover:opacity-80">
                    <span>
                      <span className="font-medium">#{o.number}</span>
                      <span className="ml-2 text-[0.88em] opacity-65">{ORDER_STATUS_LABEL[o.status as OrderStatus]}</span>
                    </span>
                    <span className="tabular-nums">{formatMoney(o.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="opacity-70">
              No orders yet.{" "}
              <Link href={`${base}/shop`} className="underline">
                Start shopping
              </Link>
            </p>
          )}
        </section>
        <section aria-labelledby="acc-profile" className="space-y-4">
          <h2 id="acc-profile" className="font-sf-heading text-[1.25em]">
            Profile
          </h2>
          <p className="text-[0.9em] opacity-70">Email: {customer.email}</p>
          <ProfileForm initial={{ name: profile?.name ?? customer.name, phone: profile?.phone ?? "", acceptsMarketing: Boolean(profile?.acceptsMarketing) }} style={style} />
        </section>
        <section aria-labelledby="acc-pw" className="space-y-4">
          <h2 id="acc-pw" className="font-sf-heading text-[1.25em]">
            Password
          </h2>
          <PasswordForm style={style} />
        </section>
      </div>
    </AccountShell>
  );
}
