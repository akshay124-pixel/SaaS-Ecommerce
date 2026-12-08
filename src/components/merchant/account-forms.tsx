"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { useAction } from "@/lib/ui/use-action";
import { changePasswordAction, resendVerificationAction } from "@/server/actions/auth";

export function AccountPasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const act = useAction(changePasswordAction, { silent: true, success: "Password changed", onSuccess: () => { setCurrent(""); setNext(""); } });
  const f = act.fieldErrors;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void act.run(current, next);
      }}
    >
      <Field label="Current password" htmlFor="ap-cur" error={f.current}>
        <Input id="ap-cur" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label="New password" htmlFor="ap-new" error={f.next ?? (Object.keys(f).length ? null : act.error)} hint="At least 8 characters, with letters and numbers.">
        <Input id="ap-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      </Field>
      <Button type="submit" loading={act.pending} disabled={!current || !next}>
        Change password
      </Button>
    </form>
  );
}

export function ResendVerification() {
  const act = useAction(resendVerificationAction, { success: "Verification email sent. Check your inbox." });
  return (
    <Button variant="outline" size="sm" loading={act.pending} onClick={() => act.run()}>
      Resend verification email
    </Button>
  );
}
