import type { Metadata } from "next";
import { listDomains, cnameTarget } from "@/server/services/domain.service";
import { getEntitlements } from "@/server/services/entitlement.service";
import { getStore } from "@/server/services/store.service";
import { env } from "@/lib/env";
import { PageHeader } from "@/components/ui/misc";
import { DomainManager } from "@/components/merchant/manage";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "Domains" };

export default async function DomainsPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "store.view", "/domains");
  const [domains, ent, store] = await Promise.all([listDomains(ctx), getEntitlements(storeId), getStore(ctx)]);
  return (
    <>
      <PageHeader title="Domains" />
      <DomainManager storeId={storeId} rows={domains} canEdit={ctx.permissions.has("domains.manage")} featureAvailable={ent.features.customDomain} cname={cnameTarget()} platformUrl={`${env.APP_URL}/store/${store.slug}`} />
    </>
  );
}
