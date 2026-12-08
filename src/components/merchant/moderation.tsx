"use client";

import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/ui/use-action";
import { moderateReviewAction, setMessageStatusAction } from "@/server/actions/merchant/customers";

export function ReviewModeration({ storeId, reviewId, status }: { storeId: string; reviewId: string; status: string }) {
  const act = useAction(moderateReviewAction, { success: (_d) => "Review updated" });
  return (
    <div className="flex shrink-0 gap-2">
      {status !== "APPROVED" ? (
        <Button size="sm" loading={act.pending} onClick={() => act.run(storeId, reviewId, "APPROVED")}>
          Publish
        </Button>
      ) : null}
      {status !== "REJECTED" ? (
        <Button size="sm" variant="outline" loading={act.pending} onClick={() => act.run(storeId, reviewId, "REJECTED")}>
          Hide
        </Button>
      ) : null}
    </div>
  );
}

export function MessageStatus({ storeId, messageId, status }: { storeId: string; messageId: string; status: string }) {
  const act = useAction(setMessageStatusAction);
  return (
    <div className="flex shrink-0 gap-2">
      {status === "NEW" ? (
        <Button size="sm" variant="outline" loading={act.pending} onClick={() => act.run(storeId, messageId, "READ")}>
          Mark read
        </Button>
      ) : null}
      <Button size="sm" variant="ghost" loading={act.pending} onClick={() => act.run(storeId, messageId, "ARCHIVED")}>
        Archive
      </Button>
    </div>
  );
}
