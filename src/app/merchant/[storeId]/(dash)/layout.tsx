import Link from "next/link";
import { requireUser } from "@/server/context";
import { listStoresForUser, getStore, rememberLastStore } from "@/server/services/store.service";
import { getEntitlements } from "@/server/services/entitlement.service";
import { listInbox, unreadInboxCount } from "@/server/services/inbox.service";
import { getPlatformSettings } from "@/server/services/auth.service";
import { SUBSCRIPTION_STATUS_LABEL } from "@/features/subscriptions/entitlements";
import { MerchantShell } from "@/components/merchant/shell";
import { pageCtx, storefrontUrl } from "../../_lib";

function Banner({ tone, children }: { tone: "warning" | "danger" | "info"; children: React.ReactNode }) {
  const cls = tone === "danger" ? "bg-danger-soft text-danger" : tone === "warning" ? "bg-warning-soft text-warning" : "bg-info-soft text-info";
  return (
    <div role="status" className={`border-b border-border px-4 py-2 text-center text-sm sm:px-6 ${cls}`}>
      <span className="text-fg">{children}</span>
    </div>
  );
}

const days = (d: Date | null) => (d ? Math.max(0, Math.ceil((new Date(d).getTime() - Date.now()) / 86400_000)) : 0);

export default async function DashLayout({ params, children }: { params: Promise<{ storeId: string }>; children: React.ReactNode }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId);
  const user = await requireUser();
  const [store, stores, ent, inbox, unread, url, platform] = await Promise.all([getStore(ctx), listStoresForUser(user.id), getEntitlements(storeId), listInbox(ctx, 20), unreadInboxCount(ctx), storefrontUrl(storeId), getPlatformSettings()]);
  if (user.lastStoreId !== storeId) await rememberLastStore(user.id, storeId);
  const base = `/merchant/${storeId}`;

  let banner: React.ReactNode = null;
  if (store.status === "SUSPENDED") banner = <Banner tone="danger">This store has been suspended by the platform. The storefront is offline. <Link className="underline" href={`${base}/support`}>Contact support</Link></Banner>;
  else if (!ent.canOperate) banner = <Banner tone="danger">Your subscription is {SUBSCRIPTION_STATUS_LABEL[ent.status].toLowerCase()}. Your data is safe, but the storefront is closed and changes are paused. <Link className="underline" href={`${base}/billing`}>Renew your plan</Link></Banner>;
  else if (ent.status === "PAST_DUE") banner = <Banner tone="warning">Your payment is overdue. The grace period ends in {days(ent.graceEndsAt)} day(s). <Link className="underline" href={`${base}/billing`}>Review billing</Link></Banner>;
  else if (ent.status === "TRIALING" && days(ent.trialEndsAt) <= 7) banner = <Banner tone="info">Your free trial ends in {days(ent.trialEndsAt)} day(s). <Link className="underline" href={`${base}/billing`}>Choose a plan</Link></Banner>;
  else if (!user.emailVerified) banner = <Banner tone="info">Please verify your email address ({user.email}). <Link className="underline" href="/merchant/account">Resend link</Link></Banner>;
  // Platform-wide notices set by the Super Admin (maintenance takes precedence over announcements).
  const platformNotice = platform.maintenanceNotice ? <Banner tone="warning">{platform.maintenanceNotice}</Banner> : platform.announcement ? <Banner tone="info">{platform.announcement}</Banner> : null;

  return (
    <MerchantShell
      store={{ id: storeId, name: store.name, status: store.status, role: ctx.role, logoUrl: store.logo?.url ?? null }}
      stores={stores.map((s) => ({ id: s.id, name: s.name, status: s.status, role: s.role, logoUrl: s.logoUrl }))}
      permissions={[...ctx.permissions]}
      user={{ name: user.name, email: user.email, isSuperAdmin: user.isSuperAdmin }}
      storefrontUrl={url}
      inbox={inbox}
      unread={unread}
      banner={
        platformNotice || banner ? (
          <>
            {platformNotice}
            {banner}
          </>
        ) : null
      }
    >
      {children}
    </MerchantShell>
  );
}
