import type { Metadata } from "next";
import { Mail } from "lucide-react";
import { listContactMessages, listSubscribers } from "@/server/services/customer.service";
import { getStore } from "@/server/services/store.service";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader, Table } from "@/components/ui/misc";
import { fmtDateTime, fmtDate } from "@/components/merchant/status";
import { MessageStatus } from "@/components/merchant/moderation";
import { pageCtx } from "../../../_lib";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const ctx = await pageCtx(storeId, "customers.view", "/messages");
  const [messages, subs, store] = await Promise.all([listContactMessages(ctx), listSubscribers(ctx), getStore(ctx)]);
  const tz = store.timezone;
  const canEdit = ctx.permissions.has("customers.edit");
  const visible = messages.filter((m) => m.status !== "ARCHIVED");
  const archived = messages.length - visible.length;
  return (
    <div className="space-y-6">
      <PageHeader title="Messages" description="Contact-form messages and newsletter sign-ups from your store." />
      <Card>
        <CardHeader title="Contact messages" description={archived ? `${archived} archived message(s) hidden` : undefined} />
        {visible.length ? (
          <ul className="divide-y divide-border">
            {visible.map((m) => (
              <li key={String(m._id)} className="flex flex-col gap-3 px-5 py-4 sm:flex-row">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{m.name}</span>
                    {m.status === "NEW" ? <Badge tone="brand">New</Badge> : null}
                    <span className="text-xs text-fg-subtle">{fmtDateTime(m.createdAt, tz)}</span>
                  </div>
                  <p className="text-sm text-fg-muted">
                    <a href={`mailto:${m.email}`} className="text-brand hover:underline">
                      {m.email}
                    </a>
                    {m.phone ? ` · ${m.phone}` : ""}
                  </p>
                  <p className="mt-2 text-sm whitespace-pre-line">{m.message}</p>
                </div>
                {canEdit ? <MessageStatus storeId={storeId} messageId={String(m._id)} status={m.status} /> : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<Mail />} title="No messages" description="Add a Contact form section to a page so customers can reach you." />
        )}
      </Card>
      <Card>
        <CardHeader title={`Newsletter subscribers (${subs.length})`} description="Collected by the newsletter section. Start Now doesn't send campaigns; export and use your email tool." />
        {subs.length ? (
          <Table>
            <thead>
              <tr>
                <th>Email</th>
                <th>Subscribed</th>
              </tr>
            </thead>
            <tbody>
              {subs.map((s) => (
                <tr key={String(s._id)}>
                  <td>{s.email}</td>
                  <td className="text-fg-muted">{fmtDate(s.createdAt, tz)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="No subscribers yet" />
        )}
      </Card>
    </div>
  );
}
