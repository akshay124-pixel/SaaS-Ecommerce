import type { Metadata } from "next";
import { listMedia } from "@/server/services/media.service";
import { getEntitlements, getUsage } from "@/server/services/entitlement.service";
import { PageHeader, Pagination } from "@/components/ui/misc";
import { MediaLibrary } from "@/components/merchant/media-library";
import { pageCtx, parsePage, withQuery } from "../../../_lib";

export const metadata: Metadata = { title: "Media library" };

export default async function MediaPage({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<{ q?: string; folder?: string; page?: string }> }) {
  const [{ storeId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx(storeId, "store.view", "/media");
  const [res, ent, usage] = await Promise.all([listMedia(ctx, { q: sp.q?.slice(0, 80), folder: sp.folder, page: parsePage(sp.page), limit: 48 }), getEntitlements(storeId), getUsage(storeId)]);
  const usedMb = usage.storageBytes / 1024 / 1024;
  const limitMb = ent.limits.storageMb;
  return (
    <>
      <PageHeader title="Media library" description={`${usedMb < 10 ? usedMb.toFixed(1) : Math.round(usedMb)} MB of ${limitMb >= 1024 ? `${limitMb / 1024} GB` : `${limitMb} MB`} used. File types are verified from the file contents on upload.`} />
      <MediaLibrary storeId={storeId} items={res.items} canEdit={ctx.permissions.has("media.edit")} q={sp.q ?? ""} folder={sp.folder ?? ""} />
      <Pagination page={res.page} pages={res.pages} hrefFor={(p) => withQuery(`/merchant/${storeId}/media`, { ...sp, page: p })} />
    </>
  );
}
