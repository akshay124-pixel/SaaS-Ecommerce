"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Textarea, Checkbox } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { useAction } from "@/lib/ui/use-action";
import { formatMoney, parseMajor, toMajorString } from "@/lib/money";
import { ORDER_STATUS_LABEL, ORDER_TRANSITIONS, canCollectCod } from "@/features/orders/state";
import type { OrderStatus } from "@/models/commerce";
import { updateOrderStatusAction, recordCodAction, markCodFailedAction, recordRefundAction, receiveReturnAction, addOrderNoteAction, decideReturnAction } from "@/server/actions/merchant/orders";

type Props = { storeId: string; orderId: string; status: OrderStatus; paymentStatus: string; inventoryState: string; total: number; canEdit: boolean };

const PRIMARY: Partial<Record<OrderStatus, OrderStatus>> = { PLACED: "CONFIRMED", CONFIRMED: "PACKED", PROCESSING: "PACKED", PACKED: "SHIPPED", SHIPPED: "OUT_FOR_DELIVERY", OUT_FOR_DELIVERY: "DELIVERED", RETURN_APPROVED: "RETURNED" };
const VERB: Partial<Record<OrderStatus, string>> = { CONFIRMED: "Confirm order", PROCESSING: "Mark processing", PACKED: "Mark packed", SHIPPED: "Mark shipped", OUT_FOR_DELIVERY: "Out for delivery", DELIVERED: "Mark delivered", CANCELLED: "Cancel order", RTO: "Mark RTO (returned to origin)", RETURNED: "Mark returned" };

type Dlg = { kind: "status"; to: OrderStatus } | { kind: "cod" } | { kind: "codFailed" } | { kind: "refund" } | { kind: "receive" } | { kind: "return"; approve: boolean } | null;

export function OrderActions(p: Props) {
  const [dlg, setDlg] = useState<Dlg>(null);
  const close = () => setDlg(null);
  if (!p.canEdit) return null;
  const nexts = (ORDER_TRANSITIONS[p.status] ?? []).filter((s) => !["RETURN_REQUESTED", "RETURN_APPROVED", "RETURN_REJECTED"].includes(s));
  const primary = PRIMARY[p.status] && nexts.includes(PRIMARY[p.status]!) ? PRIMARY[p.status]! : nexts.find((s) => s !== "CANCELLED" && s !== "RTO");
  const secondary = nexts.filter((s) => s !== primary);
  const codDue = canCollectCod(p.status) && ["PENDING", "FAILED"].includes(p.paymentStatus);

  return (
    <div className="space-y-2">
      {p.status === "RETURN_REQUESTED" ? (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setDlg({ kind: "return", approve: true })}>Approve return</Button>
          <Button variant="outline" onClick={() => setDlg({ kind: "return", approve: false })}>
            Reject return
          </Button>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {primary ? <Button onClick={() => setDlg({ kind: "status", to: primary })}>{VERB[primary] ?? ORDER_STATUS_LABEL[primary]}</Button> : null}
        {codDue ? <Button variant={primary ? "outline" : "primary"} onClick={() => setDlg({ kind: "cod" })}>Record COD payment</Button> : null}
        {secondary.map((s) => (
          <Button key={s} variant={s === "CANCELLED" || s === "RTO" ? "danger-outline" : "outline"} onClick={() => setDlg({ kind: "status", to: s })}>
            {VERB[s] ?? ORDER_STATUS_LABEL[s]}
          </Button>
        ))}
        {p.paymentStatus === "PENDING" && ["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "RTO"].includes(p.status) ? (
          <Button variant="ghost" onClick={() => setDlg({ kind: "codFailed" })}>
            Collection failed
          </Button>
        ) : null}
        {p.paymentStatus === "COLLECTED" ? (
          <Button variant="outline" onClick={() => setDlg({ kind: "refund" })}>
            Record refund
          </Button>
        ) : null}
        {["RTO", "RETURNED"].includes(p.status) && p.inventoryState === "DEDUCTED" ? (
          <Button variant="outline" onClick={() => setDlg({ kind: "receive" })}>
            Receive goods
          </Button>
        ) : null}
      </div>
      <Dialog open={!!dlg} onOpenChange={(o) => !o && close()}>
        {dlg?.kind === "status" ? <StatusDialog {...p} to={dlg.to} onDone={close} /> : null}
        {dlg?.kind === "cod" ? <MoneyDialog {...p} mode="cod" onDone={close} /> : null}
        {dlg?.kind === "refund" ? <MoneyDialog {...p} mode="refund" onDone={close} /> : null}
        {dlg?.kind === "codFailed" ? <NoteDialog title="COD collection failed" description="Record that the courier could not collect cash (customer refused, unreachable…)." label="What happened?" confirm="Record failure" run={(note) => markCodFailedAction(p.storeId, p.orderId, note)} onDone={close} /> : null}
        {dlg?.kind === "return" ? <NoteDialog title={dlg.approve ? "Approve return" : "Reject return"} description={dlg.approve ? "The customer is notified by email. Arrange pickup, then mark the order returned when the parcel arrives." : "The customer is notified by email."} label="Note to customer (optional)" confirm={dlg.approve ? "Approve" : "Reject"} run={(note) => decideReturnAction(p.storeId, p.orderId, dlg.approve, note)} onDone={close} /> : null}
        {dlg?.kind === "receive" ? <ReceiveDialog {...p} onDone={close} /> : null}
      </Dialog>
    </div>
  );
}

function StatusDialog({ storeId, orderId, total, to, onDone }: Props & { to: OrderStatus; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [carrier, setCarrier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const act = useAction(updateOrderStatusAction, { silent: true, success: `Order ${ORDER_STATUS_LABEL[to].toLowerCase()}`, onSuccess: onDone });
  const f = act.fieldErrors;
  const desc: Partial<Record<OrderStatus, string>> = {
    CONFIRMED: "The customer gets a confirmation email.",
    SHIPPED: `Stock is deducted. The customer is emailed tracking details and reminded to keep ${formatMoney(total)} ready.`,
    DELIVERED: "Next, record the cash once the courier remits it.",
    CANCELLED: "Reserved stock is released back to inventory and the customer is notified.",
    RTO: "Use when the parcel is coming back undelivered. Receive the goods when they arrive to restock.",
  };
  return (
    <DialogContent title={VERB[to] ?? ORDER_STATUS_LABEL[to]} description={desc[to]}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void act.run(storeId, orderId, { to, note: to === "CANCELLED" ? "" : note, reason: to === "CANCELLED" ? note : "", carrier, trackingNumber, trackingUrl });
        }}
      >
        {act.error && !Object.keys(f).length ? <Alert tone="danger">{act.error}</Alert> : null}
        {to === "SHIPPED" ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Courier" htmlFor="o-carrier">
                <Input id="o-carrier" maxLength={60} placeholder="Delhivery, Blue Dart…" value={carrier} onChange={(e) => setCarrier(e.target.value)} />
              </Field>
              <Field label="Tracking number" htmlFor="o-tn">
                <Input id="o-tn" maxLength={80} value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} />
              </Field>
            </div>
            <Field label="Tracking link" htmlFor="o-tu" error={f.trackingUrl}>
              <Input id="o-tu" maxLength={500} placeholder="https://…" value={trackingUrl} onChange={(e) => setTrackingUrl(e.target.value)} />
            </Field>
          </>
        ) : null}
        <Field label={to === "CANCELLED" ? "Reason (shared with the customer)" : "Internal note (optional)"} htmlFor="o-note">
          <Textarea id="o-note" maxLength={to === "CANCELLED" ? 300 : 500} className="min-h-16" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onDone}>
            Back
          </Button>
          <Button type="submit" variant={to === "CANCELLED" || to === "RTO" ? "danger" : "primary"} loading={act.pending}>
            {VERB[to] ?? "Update"}
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}

function MoneyDialog({ storeId, orderId, total, mode, onDone }: Props & { mode: "cod" | "refund"; onDone: () => void }) {
  const [amount, setAmount] = useState(toMajorString(total).replace(/\.00$/, ""));
  const [reference, setReference] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const act = useAction(mode === "cod" ? recordCodAction : recordRefundAction, { silent: true, success: mode === "cod" ? "Payment recorded" : "Refund recorded", onSuccess: onDone });
  return (
    <DialogContent title={mode === "cod" ? "Record COD payment" : "Record refund"} description={mode === "cod" ? `Confirm the cash collected for this order. It must equal the order total (${formatMoney(total)}).` : "Record a refund you've paid the customer outside Start Now (UPI, bank transfer…)."}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          let minor: number;
          try {
            minor = parseMajor(amount);
          } catch {
            return setErr("Enter an amount like 1299 or 1299.50");
          }
          setErr(null);
          void act.run(storeId, orderId, { amount: minor, reference });
        }}
      >
        <Field label="Amount (₹)" htmlFor="m-amt" error={err ?? act.error}>
          <Input id="m-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Reference" htmlFor="m-ref" hint={mode === "cod" ? "Courier remittance ID or note (optional)" : "UPI / bank reference (optional)"}>
          <Input id="m-ref" maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onDone}>
            Back
          </Button>
          <Button type="submit" loading={act.pending}>
            Record
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}

function NoteDialog({ title, description, label, confirm, run, onDone }: { title: string; description: string; label: string; confirm: string; run: (note: string) => ReturnType<typeof markCodFailedAction>; onDone: () => void }) {
  const [note, setNote] = useState("");
  const act = useAction(run, { silent: true, success: "Saved", onSuccess: onDone });
  return (
    <DialogContent title={title} description={description}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void act.run(note);
        }}
      >
        {act.error ? <Alert tone="danger">{act.error}</Alert> : null}
        <Field label={label} htmlFor="n-note">
          <Textarea id="n-note" maxLength={300} className="min-h-16" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onDone}>
            Back
          </Button>
          <Button type="submit" loading={act.pending}>
            {confirm}
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}

function ReceiveDialog({ storeId, orderId, onDone }: Props & { onDone: () => void }) {
  const [restock, setRestock] = useState(true);
  const act = useAction(receiveReturnAction, { silent: true, success: "Goods received", onSuccess: onDone });
  return (
    <DialogContent title="Receive returned goods" description="Confirm the parcel has physically arrived back. This can only be done once.">
      <div className="space-y-4">
        {act.error ? <Alert tone="danger">{act.error}</Alert> : null}
        <Checkbox checked={restock} onChange={(e) => setRestock(e.target.checked)} label="Add the items back to stock" description="Untick if the goods are damaged or unsellable." />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onDone}>
            Back
          </Button>
          <Button loading={act.pending} onClick={() => act.run(storeId, orderId, restock)}>
            Confirm receipt
          </Button>
        </div>
      </div>
    </DialogContent>
  );
}

export function OrderNoteForm({ storeId, orderId }: { storeId: string; orderId: string }) {
  const [body, setBody] = useState("");
  const act = useAction(addOrderNoteAction, { success: "Note added", onSuccess: () => setBody("") });
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (body.trim()) void act.run(storeId, orderId, body);
      }}
    >
      <Textarea aria-label="Add an internal note" placeholder="Add a note (only your team sees this)" maxLength={2000} className="min-h-16" value={body} onChange={(e) => setBody(e.target.value)} />
      <div className="flex justify-end">
        <Button type="submit" size="sm" variant="outline" loading={act.pending} disabled={!body.trim()}>
          Add note
        </Button>
      </div>
    </form>
  );
}
