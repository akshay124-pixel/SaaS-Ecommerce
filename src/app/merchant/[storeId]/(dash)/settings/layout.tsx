import { PageHeader } from "@/components/ui/misc";
import { SettingsNav } from "@/components/merchant/settings-nav";

export default async function SettingsLayout({ children, params }: { children: React.ReactNode; params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
        <SettingsNav base={`/merchant/${storeId}/settings`} />
        <div className="min-w-0 max-w-3xl space-y-6">{children}</div>
      </div>
    </>
  );
}
