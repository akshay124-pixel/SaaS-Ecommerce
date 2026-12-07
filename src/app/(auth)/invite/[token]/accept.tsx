"use client";

import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/ui/use-action";
import { acceptInviteAction } from "@/server/actions/auth";

export function AcceptInviteButton({ token }: { token: string }) {
  const { run, pending } = useAction(acceptInviteAction);
  return (
    <Button className="w-full" size="lg" loading={pending} onClick={() => run(token)}>
      Accept invitation
    </Button>
  );
}
