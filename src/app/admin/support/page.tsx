import Link from "next/link";
import { listTicketsAdmin } from "@/server/services/platform.service";
import { PageHeader } from "@/components/ui/misc";
import { TicketDesk } from "@/components/admin/forms";
import { cn } from "@/lib/ui/cn";
import { adminCtx } from "../_lib";

export const metadata = { title: "Support" };
const TABS = ["", "OPEN", "PENDING", "RESOLVED", "CLOSED"];

export default async function AdminSupport({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const sp = await searchParams;
  const a = await adminCtx();
  const tickets = await listTicketsAdmin(a, sp.status);
  return (
    <>
      <PageHeader title="Support tickets" />
      <nav className="flex gap-1" aria-label="Ticket status">
        {TABS.map((s) => (
          <Link key={s} href={s ? `/admin/support?status=${s}` : "/admin/support"} aria-current={(sp.status ?? "") === s ? "page" : undefined} className={cn("rounded-full px-3 py-1 text-sm", (sp.status ?? "") === s ? "bg-brand-soft font-medium text-brand" : "text-fg-muted hover:text-fg")}>
            {s ? s.charAt(0) + s.slice(1).toLowerCase() : "All"}
          </Link>
        ))}
      </nav>
      <TicketDesk
        key={sp.status ?? "all"}
        tickets={tickets.map((t) => ({
          id: t.id, storeId: String(t.storeId), storeName: t.storeName, subject: t.subject, status: t.status, priority: t.priority ?? "NORMAL", adminNotes: t.adminNotes ?? "", updatedAt: (t.updatedAt ?? new Date()).toISOString(),
          messages: ((t.messages ?? []) as { authorType: string; body: string; createdAt?: Date }[]).map((m) => ({ authorType: m.authorType, body: m.body, createdAt: (m.createdAt ?? new Date()).toISOString() })),
        }))}
      />
    </>
  );
}
