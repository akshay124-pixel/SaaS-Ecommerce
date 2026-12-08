"use client";

import { useState } from "react";
import { Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAction } from "@/lib/ui/use-action";
import { publishAction } from "@/server/actions/merchant/store";

/** Publishes the current draft as a new immutable version. */
export function PublishButton({ storeId, firstPublish, disabled, size = "md", hasChanges = true }: { storeId: string; firstPublish: boolean; disabled?: boolean; size?: "sm" | "md"; hasChanges?: boolean }) {
  const [note, setNote] = useState("");
  const { run } = useAction(publishAction, { success: (d) => (d.firstPublish ? "Your store is live!" : `Published version ${d.version}`) });
  return (
    <ConfirmDialog
      tone="primary"
      title={firstPublish ? "Publish your store?" : "Publish changes?"}
      description={firstPublish ? "Your storefront becomes visible to customers and starts accepting cash-on-delivery orders." : "Customers will see the latest version of your website immediately. You can roll back at any time."}
      confirmLabel="Publish"
      onConfirm={async () => (await run(storeId, note)).ok}
      trigger={
        <Button size={size} disabled={disabled || (!firstPublish && !hasChanges)}>
          <Rocket /> {firstPublish ? "Publish store" : hasChanges ? "Publish changes" : "Up to date"}
        </Button>
      }
    >
      <label className="text-sm font-medium" htmlFor="publish-note">
        Note (optional)
      </label>
      <Input id="publish-note" className="mt-1.5" maxLength={200} placeholder="e.g. Diwali banner" value={note} onChange={(e) => setNote(e.target.value)} />
    </ConfirmDialog>
  );
}
