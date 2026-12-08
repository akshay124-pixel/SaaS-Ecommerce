"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { useAction } from "@/lib/ui/use-action";
import { parseMajor } from "@/lib/money";
import { suspendStoreAction, restoreStoreAction, recordPaymentAction, extendTrialAction, changePlanAction, setMerchantStatusAction } from "@/server/actions/admin";

type Plan = { code: string; name: string; priceMonthly: number };

function ReasonDialog({ open, onOpenChange, title, description, confirm, tone = "danger", onSubmit, pending, error }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description: string; confirm: string; tone?: "danger" | "primary"; onSubmit: (reason: string) => void; pending: boolean; error: string | null }) {
  const [reason, setReason] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} description={description}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSubmit(reason); }}>
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <Field label="Reason (recorded in the audit log)" htmlFor="rd-reason" required>
            <Textarea id="rd-reason" required minLength={5} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant={tone === "danger" ? "danger" : "primary"} loading={pending} disabled={reason.trim().length < 5}>{confirm}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function StoreLifecycle({ storeId, suspended }: { storeId: string; suspended: boolean }) {
  const [open, setOpen] = useState(false);
  const act = useAction(suspended ? restoreStoreAction : suspendStoreAction, { silent: true, success: suspended ? "Store restored" : "Store suspended", onSuccess: () => setOpen(false) });
  return (
    <>
      <Button variant={suspended ? "outline" : "danger"} onClick={() => setOpen(true)}>{suspended ? "Restore store" : "Suspend store"}</Button>
      <ReasonDialog
        open={open}
        onOpenChange={setOpen}
        tone={suspended ? "primary" : "danger"}
        title={suspended ? "Restore this store?" : "Suspend this store?"}
        description={suspended ? "The store returns to the status it had before suspension." : "The storefront goes offline and new orders stop. Merchant data and existing orders are kept, and the merchant sees a suspension notice."}
        confirm={suspended ? "Restore" : "Suspend"}
        pending={act.pending}
        error={act.error}
        onSubmit={(r) => act.run(storeId, r)}
      />
    </>
  );
}

export function MerchantStatusButton({ userId, suspended, name }: { userId: string; suspended: boolean; name: string }) {
  const [open, setOpen] = useState(false);
  const act = useAction(setMerchantStatusAction, { silent: true, success: suspended ? "Account reactivated" : "Account suspended", onSuccess: () => setOpen(false) });
  return (
    <>
      <Button size="sm" variant={suspended ? "outline" : "ghost"} onClick={() => setOpen(true)}>{suspended ? "Reactivate" : "Suspend"}</Button>
      <ReasonDialog
        open={open}
        onOpenChange={setOpen}
        tone={suspended ? "primary" : "danger"}
        title={suspended ? `Reactivate ${name}?` : `Suspend ${name}?`}
        description={suspended ? "They can sign in again." : "They are signed out everywhere and can't sign in. Their stores keep running unless you suspend them separately."}
        confirm={suspended ? "Reactivate" : "Suspend account"}
        pending={act.pending}
        error={act.error}
        onSubmit={(r) => act.run(userId, suspended ? "ACTIVE" : "SUSPENDED", r)}
      />
    </>
  );
}

export function SubscriptionActions({ storeId, plans, currentPlan, requestedPlan, trialing }: { storeId: string; plans: Plan[]; currentPlan: string; requestedPlan: string | null; trialing: boolean }) {
  const [dialog, setDialog] = useState<"pay" | "trial" | "plan" | null>(null);
  const [planCode, setPlanCode] = useState(requestedPlan ?? currentPlan);
  const [months, setMonths] = useState("1");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("OFFLINE_UPI");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [days, setDays] = useState("7");
  const [reason, setReason] = useState("");
  const close = () => setDialog(null);
  const pay = useAction(recordPaymentAction, { silent: true, success: "Payment recorded and subscription activated", onSuccess: close });
  const trial = useAction(extendTrialAction, { silent: true, success: "Trial extended", onSuccess: close });
  const change = useAction(changePlanAction, { silent: true, success: "Plan changed", onSuccess: close });
  const selected = plans.find((p) => p.code === planCode);
  const expected = selected ? (selected.priceMonthly * (Number(months) || 0)) : 0;

  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => { setAmount(selected ? String(expected / 100) : ""); setDialog("pay"); }}>Record payment</Button>
      {trialing ? <Button variant="outline" onClick={() => setDialog("trial")}>Extend trial</Button> : null}
      <Button variant="outline" onClick={() => setDialog("plan")}>Change plan</Button>

      <Dialog open={dialog === "pay"} onOpenChange={(o) => !o && close()}>
        <DialogContent title="Record an offline payment" description="Use this after you've confirmed the money arrived (bank transfer, UPI or cash). The subscription becomes active for the paid period. No online payment is taken.">
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); let paise = 0; try { paise = parseMajor(amount); } catch { return; } void pay.run(storeId, { planCode, months: Number(months), amount: paise, method, reference, note }); }}>
            {pay.error && !Object.keys(pay.fieldErrors).length ? <Alert tone="danger">{pay.error}</Alert> : null}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Plan" htmlFor="pay-plan">
                <Select id="pay-plan" value={planCode} onChange={(e) => setPlanCode(e.target.value)}>
                  {plans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
                </Select>
              </Field>
              <Field label="Months" htmlFor="pay-months">
                <Input id="pay-months" type="number" min={1} max={24} value={months} onChange={(e) => setMonths(e.target.value)} />
              </Field>
              <Field label="Amount received (₹)" htmlFor="pay-amount" error={pay.fieldErrors.amount} hint={selected ? `List price: ₹${(expected / 100).toLocaleString("en-IN")}` : undefined}>
                <Input id="pay-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </Field>
              <Field label="Method" htmlFor="pay-method">
                <Select id="pay-method" value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option value="OFFLINE_UPI">UPI</option>
                  <option value="OFFLINE_BANK">Bank transfer</option>
                  <option value="OFFLINE_CASH">Cash</option>
                  <option value="OFFLINE_OTHER">Other</option>
                </Select>
              </Field>
            </div>
            <Field label="Payment reference" htmlFor="pay-ref" required error={pay.fieldErrors.reference} hint="UTR / transaction id. A reference can only be recorded once per store.">
              <Input id="pay-ref" maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} />
            </Field>
            <Field label="Note" htmlFor="pay-note">
              <Input id="pay-note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={close}>Cancel</Button>
              <Button type="submit" loading={pay.pending} disabled={!reference.trim() || !amount}>Record payment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "trial"} onOpenChange={(o) => !o && close()}>
        <DialogContent title="Extend the free trial">
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void trial.run(storeId, Number(days), reason); }}>
            {trial.error ? <Alert tone="danger">{trial.error}</Alert> : null}
            <Field label="Extra days" htmlFor="tr-days"><Input id="tr-days" type="number" min={1} max={60} value={days} onChange={(e) => setDays(e.target.value)} /></Field>
            <Field label="Reason" htmlFor="tr-reason" required><Input id="tr-reason" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={close}>Cancel</Button>
              <Button type="submit" loading={trial.pending} disabled={reason.trim().length < 3}>Extend trial</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "plan"} onOpenChange={(o) => !o && close()}>
        <DialogContent title="Change plan without payment" description="For complimentary upgrades or downgrades. Billing dates are unchanged; nothing is deleted if new limits are lower, but the store can't add more until it's back under the limit.">
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void change.run(storeId, planCode, reason); }}>
            {change.error ? <Alert tone="danger">{change.error}</Alert> : null}
            <Field label="Plan" htmlFor="cp-plan">
              <Select id="cp-plan" value={planCode} onChange={(e) => setPlanCode(e.target.value)}>
                {plans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
              </Select>
            </Field>
            <Field label="Reason" htmlFor="cp-reason" required><Input id="cp-reason" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={close}>Cancel</Button>
              <Button type="submit" loading={change.pending} disabled={reason.trim().length < 3 || planCode === currentPlan}>Change plan</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
