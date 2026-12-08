import { listPlansAdmin } from "@/server/services/platform.service";
import { PageHeader } from "@/components/ui/misc";
import { PlansManager, type PlanRow } from "@/components/admin/forms";
import { adminCtx } from "../_lib";

export const metadata = { title: "Plans" };

export default async function AdminPlans() {
  await adminCtx();
  const plans = await listPlansAdmin();
  return (
    <>
      <PageHeader title="Plans" description="Prices are monthly and collected offline." />
      <PlansManager
        plans={plans.map((p) => ({
          id: p.id, code: p.code, name: p.name, description: p.description ?? "", priceMonthly: p.priceMonthly, sortOrder: p.sortOrder ?? 0, isDefaultTrialPlan: Boolean(p.isDefaultTrialPlan), status: p.status ?? "ACTIVE", subscribers: p.subscribers, version: p.version ?? 1,
          features: { customDomain: !!p.features?.customDomain, premiumThemes: !!p.features?.premiumThemes, advancedAnalytics: !!p.features?.advancedAnalytics, advancedBuilder: !!p.features?.advancedBuilder, staffAccounts: !!p.features?.staffAccounts, csvImport: !!p.features?.csvImport },
          limits: { products: p.limits?.products ?? 0, staff: p.limits?.staff ?? 0, storageMb: p.limits?.storageMb ?? 0, pages: p.limits?.pages ?? 0 },
        }) satisfies PlanRow)}
      />
    </>
  );
}
