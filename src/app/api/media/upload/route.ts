import { NextResponse } from "next/server";
import { toErrorPayload, AppError } from "@/lib/errors";
import { requireStoreAccess } from "@/server/context";
import { uploadMedia, MAX_UPLOAD_BYTES } from "@/server/services/media.service";
import { rateLimit } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/url";

/** Authenticated, server-proxied upload: type is detected from bytes, size capped, quota reserved. */
export async function POST(req: Request) {
  try {
    if (!isSameOriginRequest(req)) throw new AppError("FORBIDDEN", "Cross-site upload rejected");
    const len = Number(req.headers.get("content-length") ?? 0);
    if (len > MAX_UPLOAD_BYTES + 64 * 1024) throw new AppError("VALIDATION", "Images must be 4 MB or smaller");
    const form = await req.formData();
    const storeId = String(form.get("storeId") ?? "");
    const ctx = await requireStoreAccess(storeId, "media.edit");
    await rateLimit(`upload:${ctx.userId}`, 60, 300);
    const file = form.get("file");
    if (!(file instanceof File)) throw new AppError("VALIDATION", "Choose an image to upload");
    const media = await uploadMedia(ctx, { data: Buffer.from(await file.arrayBuffer()), name: file.name }, String(form.get("folder") ?? "general"), String(form.get("alt") ?? ""));
    return NextResponse.json({ ok: true, data: media });
  } catch (err) {
    const { status, ...error } = toErrorPayload(err);
    return NextResponse.json({ ok: false, error }, { status });
  }
}
