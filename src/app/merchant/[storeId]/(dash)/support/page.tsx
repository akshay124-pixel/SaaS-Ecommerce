import type { Metadata } from "next";
import { listMyTickets } from "@/server/services/platform.service";
import { PageHeader } from "@/components/ui/misc";
import { SupportDesk } from "@/components/merchant/manage";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "Support" };

export default async function SupportPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "store.view", "/support");
  const tickets = await listMyTickets(ctx);
  return (
    <>
      <PageHeader title="Support" description="Talk to the Start Now team about your store, billing or any problem." />
      <SupportDesk
        storeId={storeId}
        tickets={tickets.map((t) => ({
          id: String(t._id),
          subject: t.subject,
          status: t.status,
          priority: t.priority,
          updatedAt: new Date(t.updatedAt ?? t.createdAt).toISOString(),
          messages: (t.messages ?? []).map((m: { authorType?: string | null; body?: string | null; createdAt?: Date | null }) => ({ authorType: m.authorType ?? "", body: m.body ?? "", at: new Date(m.createdAt ?? t.createdAt).toISOString() })),
        }))}
      />
    </>
  );
}
