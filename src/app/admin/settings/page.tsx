import { getPlatformSettings } from "@/server/services/auth.service";
import { PageHeader } from "@/components/ui/misc";
import { PlatformSettingsEditor } from "@/components/admin/forms";
import { adminCtx } from "../_lib";

export const metadata = { title: "Platform settings" };

export default async function AdminSettings() {
  await adminCtx();
  const s = await getPlatformSettings();
  return (
    <>
      <PageHeader title="Platform settings" />
      <PlatformSettingsEditor initial={{ brandName: s.brandName ?? "Start Now", supportEmail: s.supportEmail ?? "", supportPhone: s.supportPhone ?? "", trialDays: s.trialDays ?? 14, graceDays: s.graceDays ?? 7, registrationOpen: s.registrationOpen !== false, maintenanceNotice: s.maintenanceNotice ?? "", announcement: s.announcement ?? "" }} />
    </>
  );
}
