"use client";

import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useAction } from "@/lib/ui/use-action";
import { setStoreVisibilityAction } from "@/server/actions/merchant/store";
import { PublishButton } from "./publish";

/** Take the storefront offline / back online, archive, or restore an archived store as a draft. */
export function StoreVisibility({ storeId, status, canPublish, canArchive }: { storeId: string; status: string; canPublish: boolean; canArchive: boolean }) {
  const act = useAction(setStoreVisibilityAction, { success: (_d) => "Store updated" });
  if (status === "SUSPENDED") return null;
  return (
    <Card>
      <CardHeader title="Store visibility" description={status === "PUBLISHED" ? "Your store is live and accepting orders." : status === "UNPUBLISHED" ? "Your store is offline. Customers see an 'unavailable' page; your data and orders are kept." : status === "ARCHIVED" ? "This store is archived and hidden from your store list." : "Your store hasn't been published yet."} />
      <CardBody className="flex flex-wrap gap-2">
        {canPublish && status === "PUBLISHED" ? (
          <ConfirmDialog title="Take your store offline?" description="Customers can't browse or order until you publish again. Existing orders can still be processed here." confirmLabel="Take offline" onConfirm={async () => (await act.run(storeId, "UNPUBLISHED")).ok} trigger={<Button variant="outline">Take store offline</Button>} />
        ) : null}
        {canPublish && status === "UNPUBLISHED" ? <PublishButton storeId={storeId} firstPublish={false} /> : null}
        {canArchive && status === "ARCHIVED" ? (
          <Button variant="outline" loading={act.pending} onClick={() => act.run(storeId, "DRAFT")}>Restore as draft</Button>
        ) : null}
        {canArchive && status !== "ARCHIVED" ? (
          <ConfirmDialog title="Archive this store?" description="The storefront goes offline and the store is hidden from your store list. Nothing is deleted; you can restore it from this page (keep the link) or via support." confirmLabel="Archive store" onConfirm={async () => (await act.run(storeId, "ARCHIVED")).ok} trigger={<Button variant="danger-outline">Archive store</Button>} />
        ) : null}
      </CardBody>
    </Card>
  );
}
