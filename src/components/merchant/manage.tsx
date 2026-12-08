"use client";

import { useState } from "react";
import { Check, Copy, Globe, MessageSquare, Plus, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { EmptyState, Table } from "@/components/ui/misc";
import { useAction } from "@/lib/ui/use-action";
import { formatMoney } from "@/lib/money";
import { ROLE_LABELS, type StoreRole } from "@/config/permissions";
import { addDomainAction, verifyDomainAction, setPrimaryDomainAction, removeDomainAction, inviteStaffAction, revokeInvitationAction, changeMemberRoleAction, removeMemberAction, requestPlanChangeAction, cancelPlanChangeAction, openTicketAction, replyTicketAction } from "@/server/actions/merchant/manage";

function CopyValue({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className="flex items-center gap-1.5">
      <code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs break-all">{value}</code>
      <button type="button" aria-label="Copy" className="text-fg-subtle hover:text-fg" onClick={() => navigator.clipboard.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}>
        {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      </button>
    </span>
  );
}

/* ───────── Domains ───────── */

export type DomainRow = { id: string; hostname: string; status: string; isPrimary: boolean; verifiedAt: string | null; lastCheckError: string | null; txtName: string; txtValue: string; sslStatus?: string | null };

export function DomainManager({ storeId, rows, canEdit, featureAvailable, cname, platformUrl }: { storeId: string; rows: DomainRow[]; canEdit: boolean; featureAvailable: boolean; cname: string; platformUrl: string }) {
  const [host, setHost] = useState("");
  const add = useAction(addDomainAction, { silent: true, success: "Domain added. Add the DNS records below, then verify.", onSuccess: () => setHost("") });
  const verify = useAction(verifyDomainAction, { success: (d) => (d.verified ? "Domain verified" : null), onSuccess: (d) => !d.verified && toast.warning("Not verified yet. Check the DNS records and try again later.") });
  const primary = useAction(setPrimaryDomainAction, { success: "Primary domain updated" });
  const remove = useAction(removeDomainAction, { success: "Domain removed" });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Free store address" />
        <CardBody className="text-sm">
          <a href={platformUrl} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
            {platformUrl.replace(/^https?:\/\//, "")}
          </a>
          <p className="mt-1 text-fg-muted">Always available, even after you connect your own domain.</p>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Custom domains" description="Use your own domain, e.g. shop.yourbrand.in. You'll prove ownership with a DNS TXT record, then point the domain to us with a CNAME." />
        <CardBody className="space-y-4">
          {!featureAvailable ? <Alert tone="info">Custom domains are not included in your current plan. Upgrade from Billing to connect one.</Alert> : null}
          {canEdit && featureAvailable ? (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void add.run(storeId, host);
              }}
            >
              <Input className="min-w-56 flex-1" placeholder="shop.yourbrand.in" aria-label="Domain name" value={host} onChange={(e) => setHost(e.target.value.trim().toLowerCase())} />
              <Button type="submit" loading={add.pending} disabled={!host}>
                <Plus /> Add domain
              </Button>
              {add.error ? <p className="w-full text-sm text-danger">{add.fieldErrors.hostname ?? add.error}</p> : null}
            </form>
          ) : null}
          {rows.length ? (
            <ul className="space-y-4">
              {rows.map((d) => (
                <li key={d.id} className="rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Globe className="size-4 text-fg-subtle" aria-hidden />
                    <span className="font-medium">{d.hostname}</span>
                    <Badge tone={d.status === "VERIFIED" ? "success" : d.status === "FAILED" ? "danger" : "warning"}>{d.status === "VERIFIED" ? "Verified" : d.status === "FAILED" ? "Not verified" : "Pending"}</Badge>
                    {d.isPrimary ? <Badge tone="brand">Primary</Badge> : null}
                    {canEdit ? (
                      <div className="ml-auto flex gap-2">
                        <Button size="sm" variant="outline" loading={verify.pending} onClick={() => verify.run(storeId, d.id)}>
                          {d.status === "VERIFIED" ? "Re-check" : "Verify"}
                        </Button>
                        {d.status === "VERIFIED" && !d.isPrimary ? (
                          <Button size="sm" variant="outline" loading={primary.pending} onClick={() => primary.run(storeId, d.id)}>
                            Make primary
                          </Button>
                        ) : null}
                        <ConfirmDialog
                          title={`Remove ${d.hostname}?`}
                          description="Visitors using this domain will no longer reach your store. Your free address keeps working."
                          confirmLabel="Remove"
                          onConfirm={async () => (await remove.run(storeId, d.id)).ok}
                          trigger={
                            <Button size="icon" variant="ghost" aria-label={`Remove ${d.hostname}`}>
                              <Trash2 />
                            </Button>
                          }
                        />
                      </div>
                    ) : null}
                  </div>
                  {d.lastCheckError ? <p className="mt-2 text-sm text-warning">{d.lastCheckError}</p> : null}
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="text-xs text-fg-muted">
                        <tr>
                          <th className="py-1 pr-4 font-medium">Type</th>
                          <th className="py-1 pr-4 font-medium">Name / host</th>
                          <th className="py-1 font-medium">Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="py-1.5 pr-4 align-top">TXT</td>
                          <td className="py-1.5 pr-4 align-top">
                            <CopyValue value={d.txtName} />
                          </td>
                          <td className="py-1.5 align-top">
                            <CopyValue value={d.txtValue} />
                          </td>
                        </tr>
                        <tr>
                          <td className="py-1.5 pr-4 align-top">CNAME</td>
                          <td className="py-1.5 pr-4 align-top">
                            <CopyValue value={d.hostname} />
                          </td>
                          <td className="py-1.5 align-top">
                            <CopyValue value={cname} />
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-muted">No custom domains yet.</p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

/* ───────── Staff ───────── */

export type StaffData = { members: { userId: string; role: StoreRole; name: string; email: string; lastLoginAt: string | null }[]; invitations: { id: string; email: string; role: StoreRole; expiresAt: string }[]; assignable: StoreRole[] };

export function StaffManager({ storeId, data, me, canManage, staffLimit }: { storeId: string; data: StaffData; me: string; canManage: boolean; staffLimit: number }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StoreRole>(data.assignable.includes("STORE_MANAGER") ? "STORE_MANAGER" : (data.assignable[0] ?? "ANALYST"));
  const invite = useAction(inviteStaffAction, { silent: true, success: "Invitation sent", onSuccess: () => { setOpen(false); setEmail(""); } });
  const revoke = useAction(revokeInvitationAction, { success: "Invitation revoked" });
  const changeRole = useAction(changeMemberRoleAction, { success: "Role updated" });
  const removeM = useAction(removeMemberAction, { success: "Member removed" });
  const used = data.members.filter((m) => m.role !== "STORE_OWNER").length + data.invitations.length;
  const atLimit = staffLimit >= 0 && used >= staffLimit;

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-fg-muted">{staffLimit < 0 ? `${used} staff` : `${used} of ${staffLimit} staff seats used`}</p>
        {canManage ? (
          <Button onClick={() => setOpen(true)} disabled={atLimit} title={atLimit ? "Staff limit reached for your plan" : undefined}>
            <UserPlus /> Invite staff
          </Button>
        ) : null}
      </div>
      <Card>
        <Table>
          <thead>
            <tr>
              <th>Member</th>
              <th>Role</th>
              <th>Last sign-in</th>
              {canManage ? <th className="w-16" /> : null}
            </tr>
          </thead>
          <tbody>
            {data.members.map((m) => {
              const editable = canManage && m.userId !== me && m.role !== "STORE_OWNER" && data.assignable.includes(m.role);
              return (
                <tr key={m.userId}>
                  <td>
                    <span className="font-medium">{m.name || m.email}</span>
                    {m.userId === me ? <Badge className="ml-2">You</Badge> : null}
                    <span className="block text-xs text-fg-muted">{m.email}</span>
                  </td>
                  <td>
                    {editable ? (
                      <Select aria-label={`Role for ${m.email}`} className="h-8 w-auto" value={m.role} onChange={(e) => changeRole.run(storeId, m.userId, e.target.value)}>
                        {data.assignable.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      ROLE_LABELS[m.role]
                    )}
                  </td>
                  <td className="text-fg-muted">{m.lastLoginAt ? new Date(m.lastLoginAt).toLocaleDateString("en-IN", { dateStyle: "medium" }) : "—"}</td>
                  {canManage ? (
                    <td className="text-right">
                      {editable ? (
                        <ConfirmDialog
                          title={`Remove ${m.name || m.email}?`}
                          description="They lose access to this store immediately."
                          confirmLabel="Remove"
                          onConfirm={async () => (await removeM.run(storeId, m.userId)).ok}
                          trigger={
                            <Button variant="ghost" size="icon" aria-label={`Remove ${m.email}`}>
                              <Trash2 />
                            </Button>
                          }
                        />
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              );
            })}
            {data.invitations.map((i) => (
              <tr key={i.id}>
                <td>
                  <span className="font-medium">{i.email}</span>
                  <span className="block text-xs text-fg-muted">Invitation expires {new Date(i.expiresAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</span>
                </td>
                <td>
                  {ROLE_LABELS[i.role]} <Badge tone="warning">Invited</Badge>
                </td>
                <td className="text-fg-muted">—</td>
                {canManage ? (
                  <td className="text-right">
                    <Button variant="ghost" size="sm" loading={revoke.pending} onClick={() => revoke.run(storeId, i.id)}>
                      Revoke
                    </Button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Invite a team member" description="They'll get an email link to join. Invitations expire after 7 days.">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void invite.run(storeId, { email, role });
            }}
          >
            {invite.error && !Object.keys(invite.fieldErrors).length ? <Alert tone="danger">{invite.error}</Alert> : null}
            <Field label="Email" htmlFor="inv-email" error={invite.fieldErrors.email} required>
              <Input id="inv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Role" htmlFor="inv-role">
              <Select id="inv-role" value={role} onChange={(e) => setRole(e.target.value as StoreRole)}>
                {data.assignable.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </Select>
            </Field>
            <RoleHelp role={role} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={invite.pending}>
                Send invitation
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

const ROLE_HELP: Partial<Record<StoreRole, string>> = {
  STORE_ADMIN: "Everything except billing and closing the store.",
  STORE_MANAGER: "Products, orders, customers, discounts, website and analytics. No staff, domains or billing.",
  ORDER_MANAGER: "View and fulfil orders, view customers and products.",
  PRODUCT_MANAGER: "Products, inventory, media and reviews.",
  ANALYST: "Read-only access to analytics, orders, products and customers, plus exports.",
};
function RoleHelp({ role }: { role: StoreRole }) {
  return ROLE_HELP[role] ? <p className="text-sm text-fg-muted">{ROLE_HELP[role]}</p> : null;
}

/* ───────── Billing ───────── */

export type PlanCard = { code: string; name: string; description: string; priceMonthly: number; limits: { products: number; staff: number; storageMb: number }; current: boolean };

export function PlanPicker({ storeId, plans, pending, canManage }: { storeId: string; plans: PlanCard[]; pending: { planCode: string; kind: string } | null; canManage: boolean }) {
  const [choose, setChoose] = useState<PlanCard | null>(null);
  const [note, setNote] = useState("");
  const req = useAction(requestPlanChangeAction, { silent: true, success: "Request sent. Our team will contact you to complete payment.", onSuccess: () => setChoose(null) });
  const cancel = useAction(cancelPlanChangeAction, { success: "Request cancelled" });
  const lim = (n: number, unit = "") => (n < 0 ? "Unlimited" : `${n.toLocaleString("en-IN")}${unit}`);
  return (
    <>
      {pending ? (
        <Alert tone="info" title={`Plan change requested: ${plans.find((p) => p.code === pending.planCode)?.name ?? pending.planCode}`} className="mb-4">
          Payments are collected offline (UPI or bank transfer) and applied by the Start Now team.{" "}
          {canManage ? (
            <Button variant="link" size="sm" className="h-auto p-0" loading={cancel.pending} onClick={() => cancel.run(storeId)}>
              Cancel request
            </Button>
          ) : null}
        </Alert>
      ) : null}
      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => (
          <Card key={p.code} className={p.current ? "border-brand ring-1 ring-brand" : ""}>
            <CardBody className="flex h-full flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">{p.name}</h3>
                {p.current ? <Badge tone="brand">Current</Badge> : null}
              </div>
              <p className="font-display text-2xl font-semibold">
                {p.priceMonthly ? formatMoney(p.priceMonthly) : "Free"}
                {p.priceMonthly ? <span className="text-sm font-normal text-fg-muted"> /month</span> : null}
              </p>
              <p className="text-sm text-fg-muted">{p.description}</p>
              <ul className="space-y-1 text-sm">
                <li>{lim(p.limits.products)} products</li>
                <li>{lim(p.limits.staff)} staff accounts</li>
                <li>{p.limits.storageMb < 0 ? "Unlimited" : p.limits.storageMb >= 1024 ? `${p.limits.storageMb / 1024} GB` : `${p.limits.storageMb} MB`} media storage</li>
              </ul>
              {canManage && !p.current ? (
                <Button variant="outline" className="mt-auto" disabled={pending?.planCode === p.code} onClick={() => setChoose(p)}>
                  {pending?.planCode === p.code ? "Requested" : `Switch to ${p.name}`}
                </Button>
              ) : null}
            </CardBody>
          </Card>
        ))}
      </div>
      <Dialog open={!!choose} onOpenChange={(o) => !o && setChoose(null)}>
        {choose ? (
          <DialogContent title={`Request ${choose.name}`} description="We'll email you payment details (UPI / bank transfer). Your plan changes once payment is confirmed. Downgrades never delete data; you'll be asked to reduce usage first if needed.">
            <div className="space-y-4">
              {req.error ? <Alert tone="danger">{req.error}</Alert> : null}
              <Field label="Note (optional)" htmlFor="pl-note">
                <Textarea id="pl-note" maxLength={300} className="min-h-16" value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setChoose(null)}>
                  Cancel
                </Button>
                <Button loading={req.pending} onClick={() => req.run(storeId, choose.code, note)}>
                  Send request
                </Button>
              </div>
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}

/* ───────── Support ───────── */

export type Ticket = { id: string; subject: string; status: string; priority: string; updatedAt: string; messages: { authorType: string; body: string; at: string }[] };

export function SupportDesk({ storeId, tickets }: { storeId: string; tickets: Ticket[] }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<string | null>(null);
  const [form, setForm] = useState({ subject: "", body: "", priority: "NORMAL" });
  const [reply, setReply] = useState("");
  const create = useAction(openTicketAction, { silent: true, success: "Ticket opened. You will be notified when support replies.", onSuccess: () => { setOpen(false); setForm({ subject: "", body: "", priority: "NORMAL" }); } });
  const send = useAction(replyTicketAction, { success: "Reply sent", onSuccess: () => setReply("") });
  const t = tickets.find((x) => x.id === view) ?? null;
  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setOpen(true)}>
          <Plus /> New ticket
        </Button>
      </div>
      <Card>
        {tickets.length ? (
          <ul className="divide-y divide-border">
            {tickets.map((x) => (
              <li key={x.id}>
                <button type="button" onClick={() => setView(x.id)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-surface-2/50">
                  <MessageSquare className="size-4 shrink-0 text-fg-subtle" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{x.subject}</span>
                    <span className="text-xs text-fg-muted">
                      {x.messages.length} message(s) · updated {new Date(x.updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                  </span>
                  <Badge tone={x.status === "OPEN" ? "info" : x.status === "PENDING" ? "warning" : x.status === "RESOLVED" ? "success" : "neutral"}>{x.status.toLowerCase()}</Badge>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<MessageSquare />} title="No support tickets" description="Questions about your store, billing or a problem? Open a ticket and the Start Now team will help." />
        )}
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="New support ticket">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void create.run(storeId, form);
            }}
          >
            {create.error && !Object.keys(create.fieldErrors).length ? <Alert tone="danger">{create.error}</Alert> : null}
            <Field label="Subject" htmlFor="t-sub" error={create.fieldErrors.subject} required>
              <Input id="t-sub" maxLength={160} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
            </Field>
            <Field label="How can we help?" htmlFor="t-body" error={create.fieldErrors.body} required>
              <Textarea id="t-body" maxLength={5000} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            </Field>
            <Field label="Priority" htmlFor="t-pri">
              <Select id="t-pri" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="LOW">Low</option>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High: my store can&apos;t take orders</option>
              </Select>
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={create.pending}>
                Open ticket
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!t} onOpenChange={(o) => !o && setView(null)}>
        {t ? (
          <DialogContent title={t.subject} description={`Status: ${t.status.toLowerCase()} · priority ${t.priority.toLowerCase()}`} wide>
            <ol className="max-h-[45dvh] space-y-3 overflow-y-auto">
              {t.messages.map((m, i) => (
                <li key={i} className={m.authorType === "MERCHANT" ? "ml-8 rounded-lg bg-brand-soft/50 p-3" : "mr-8 rounded-lg bg-surface-2 p-3"}>
                  <p className="text-xs font-medium text-fg-muted">
                    {m.authorType === "MERCHANT" ? "You" : "Start Now support"} · {new Date(m.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                  <p className="mt-1 text-sm whitespace-pre-line">{m.body}</p>
                </li>
              ))}
            </ol>
            {t.status !== "CLOSED" ? (
              <form
                className="mt-4 space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (reply.trim()) void send.run(storeId, t.id, reply);
                }}
              >
                <Textarea aria-label="Reply" placeholder="Write a reply" maxLength={5000} value={reply} onChange={(e) => setReply(e.target.value)} />
                <div className="flex justify-end">
                  <Button type="submit" loading={send.pending} disabled={!reply.trim()}>
                    Send reply
                  </Button>
                </div>
              </form>
            ) : (
              <p className="mt-4 text-sm text-fg-muted">This ticket is closed. Open a new one if you need more help.</p>
            )}
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
