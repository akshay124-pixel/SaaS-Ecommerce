import "server-only";
import { Types } from "mongoose";
import { AppError } from "@/lib/errors";
import { detectImage, imageSize } from "@/lib/media/detect";
import { mediaDriver, driverByName } from "@/lib/media/drivers";
import { MediaAsset, Product, Category, Collection, Store, SiteDraft, PublishedVersion, Order } from "@/models";
import { assertPermission, oid, type MerchantCtx } from "@/server/context";
import { reserveQuota, releaseQuota } from "./entitlement.service";
import { audit } from "@/server/audit";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // below serverless body limits
export const MEDIA_FOLDERS = ["general", "products", "branding", "banners", "collections", "pages"] as const;

export type MediaDto = { id: string; url: string; alt: string; folder: string; bytes: number; width?: number; height?: number; originalName: string; createdAt: string };

function toDto(a: { _id: unknown; url: string; alt?: string | null; folder?: string | null; bytes: number; width?: number | null; height?: number | null; originalName?: string | null; createdAt?: Date }): MediaDto {
  return { id: String(a._id), url: a.url, alt: a.alt ?? "", folder: a.folder ?? "general", bytes: a.bytes, width: a.width ?? undefined, height: a.height ?? undefined, originalName: a.originalName ?? "", createdAt: (a.createdAt ?? new Date()).toISOString() };
}

export async function uploadMedia(ctx: MerchantCtx, file: { data: Buffer; name: string }, folder: string, alt = ""): Promise<MediaDto> {
  assertPermission(ctx, "media.edit");
  if (!MEDIA_FOLDERS.includes(folder as (typeof MEDIA_FOLDERS)[number])) folder = "general";
  if (file.data.length === 0) throw new AppError("VALIDATION", "The file is empty");
  if (file.data.length > MAX_UPLOAD_BYTES) throw new AppError("VALIDATION", "Images must be 4 MB or smaller");
  const kind = detectImage(new Uint8Array(file.data));
  if (!kind) throw new AppError("VALIDATION", "Only JPEG, PNG, WebP, GIF or AVIF images are supported");
  const driver = mediaDriver();
  await reserveQuota(ctx.storeId, "storageBytes", file.data.length);
  try {
    const dims = imageSize(new Uint8Array(file.data), kind);
    const stored = await driver.put(ctx.storeId, folder, file.data, kind.ext, kind.mime);
    const asset = await MediaAsset.create({
      storeId: ctx.storeOid,
      provider: driver.name,
      key: stored.key,
      url: stored.url,
      format: stored.format,
      mime: kind.mime,
      bytes: file.data.length,
      width: stored.width ?? dims.width,
      height: stored.height ?? dims.height,
      alt: alt.slice(0, 300),
      folder,
      originalName: file.name.replace(/[^\w.\- ]/g, "").slice(0, 200),
      uploadedBy: ctx.userId,
    });
    return toDto(asset.toObject());
  } catch (err) {
    await releaseQuota(ctx.storeId, "storageBytes", file.data.length);
    throw err;
  }
}

export async function listMedia(ctx: MerchantCtx, opts: { folder?: string; q?: string; page?: number; limit?: number }) {
  assertPermission(ctx, "store.view");
  const limit = Math.min(Math.max(opts.limit ?? 40, 1), 100);
  const page = Math.max(opts.page ?? 1, 1);
  const filter: Record<string, unknown> = { storeId: ctx.storeOid };
  if (opts.folder && MEDIA_FOLDERS.includes(opts.folder as (typeof MEDIA_FOLDERS)[number])) filter.folder = opts.folder;
  if (opts.q) filter.$or = [{ originalName: { $regex: escapeRegex(opts.q), $options: "i" } }, { alt: { $regex: escapeRegex(opts.q), $options: "i" } }];
  const [items, total] = await Promise.all([
    MediaAsset.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    MediaAsset.countDocuments(filter),
  ]);
  return { items: items.map(toDto), total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

export function escapeRegex(s: string) {
  return s.slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function updateMediaAlt(ctx: MerchantCtx, id: string, alt: string) {
  assertPermission(ctx, "media.edit");
  const res = await MediaAsset.updateOne({ _id: oid(id), storeId: ctx.storeOid }, { $set: { alt: alt.slice(0, 300) } });
  if (!res.matchedCount) throw new AppError("NOT_FOUND", "Image not found");
}

/** Ensures an asset id + url pair belongs to the acting store (used when attaching media). */
export async function assertMediaBelongs(ctx: MerchantCtx, assetId: string, url?: string) {
  const a = await MediaAsset.findOne({ _id: oid(assetId), storeId: ctx.storeOid }).select("url").lean();
  if (!a || (url && a.url !== url)) throw new AppError("FORBIDDEN", "That image does not belong to this store");
}

/** Where is this asset still used? Deletion is blocked while any reference exists. */
export async function mediaReferences(ctx: MerchantCtx, assetId: Types.ObjectId, url: string): Promise<string[]> {
  const s = ctx.storeOid;
  const refs: string[] = [];
  const [p, c, col, store, draft, order] = await Promise.all([
    Product.exists({ storeId: s, $or: [{ "images.assetId": assetId }, { "images.url": url }] }),
    Category.exists({ storeId: s, "image.url": url }),
    Collection.exists({ storeId: s, "image.url": url }),
    Store.exists({ _id: s, $or: [{ "logo.url": url }, { "favicon.url": url }] }),
    SiteDraft.findOne({ storeId: s }).lean(),
    Order.exists({ storeId: s, "items.image": url }),
  ]);
  if (p) refs.push("a product");
  if (c) refs.push("a category");
  if (col) refs.push("a collection");
  if (store) refs.push("your store branding");
  if (draft && JSON.stringify(draft.pages).includes(url)) refs.push("your website draft");
  if (order) refs.push("past orders");
  const st = await Store.findById(s).select("activeVersionId").lean();
  if (st?.activeVersionId) {
    const live = await PublishedVersion.findOne({ _id: st.activeVersionId, storeId: s }).lean();
    if (live && JSON.stringify(live.snapshot).includes(url)) refs.push("your live website");
  }
  return refs;
}

export async function deleteMedia(ctx: MerchantCtx, id: string) {
  assertPermission(ctx, "media.edit");
  const asset = await MediaAsset.findOne({ _id: oid(id), storeId: ctx.storeOid }).lean();
  if (!asset) throw new AppError("NOT_FOUND", "Image not found");
  const refs = await mediaReferences(ctx, asset._id as Types.ObjectId, asset.url);
  if (refs.length) throw new AppError("CONFLICT", `This image is still used in ${refs.join(", ")}. Remove it there first.`);
  await MediaAsset.deleteOne({ _id: asset._id, storeId: ctx.storeOid });
  await releaseQuota(ctx.storeId, "storageBytes", asset.bytes);
  try {
    await driverByName(asset.provider).remove(asset.key);
  } catch (err) {
    console.error("[media] provider delete failed", err);
  }
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "media.deleted", targetType: "MediaAsset", targetId: id });
}
