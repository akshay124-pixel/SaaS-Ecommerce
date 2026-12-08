import type { Metadata } from "next";
import { listStaff } from "@/server/services/staff.service";
import { getEntitlements } from "@/server/services/entitlement.service";
import { PageHeader } from "@/components/ui/misc";
import { StaffManager } from "@/components/merchant/manage";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "Staff" };

export default async function StaffPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "store.view", "/staff");
  const [data, ent] = await Promise.all([listStaff(ctx), getEntitlements(storeId)]);
  return (
    <>
      <PageHeader title="Staff & permissions" description="Give your team access with a role that matches their job. Only the owner can manage billing." />
      <StaffManager storeId={storeId} data={data} me={ctx.userId} canManage={ctx.permissions.has("staff.manage")} staffLimit={ent.limits.staff} />
    </>
  );
}
