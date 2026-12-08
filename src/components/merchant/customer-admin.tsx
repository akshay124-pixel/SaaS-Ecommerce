"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/input";
import { SwitchField } from "@/components/ui/menu";
import { useAction } from "@/lib/ui/use-action";
import { updateCustomerAdminAction } from "@/server/actions/merchant/customers";

export function CustomerAdminForm({ storeId, customerId, notes: n0, status: s0, registered }: { storeId: string; customerId: string; notes: string; status: "ACTIVE" | "SUSPENDED"; registered: boolean }) {
  const [notes, setNotes] = useState(n0);
  const [blocked, setBlocked] = useState(s0 === "SUSPENDED");
  const save = useAction(updateCustomerAdminAction, { success: "Customer updated" });
  const dirty = notes !== n0 || blocked !== (s0 === "SUSPENDED");
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save.run(storeId, customerId, { notes, status: blocked ? "SUSPENDED" : "ACTIVE" });
      }}
    >
      <Field label="Internal notes" htmlFor="cu-notes" hint="Only your team sees these.">
        <Textarea id="cu-notes" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {registered ? <SwitchField label="Block account" description="Signs them out and prevents signing in. Existing orders are unaffected." checked={blocked} onCheckedChange={setBlocked} /> : null}
      <Button type="submit" size="sm" loading={save.pending} disabled={!dirty}>
        Save
      </Button>
    </form>
  );
}
