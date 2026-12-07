import fs from "node:fs/promises";
import path from "node:path";
import { LOCAL_MEDIA_ROOT } from "@/lib/media/drivers";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", avif: "image/avif" };

/**
 * Serves files stored by the local media driver (development / single-server installs).
 * Names are random tokens validated by strict patterns, so no path traversal is possible.
 * Media is public by design (it appears on storefronts); uploads are authorised separately.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ storeId: string; file: string }> }) {
  const { storeId, file } = await params;
  const m = file.match(/^[\w-]{8,40}\.(jpg|png|gif|webp|avif)$/);
  if (!/^[a-f0-9]{24}$/.test(storeId) || !m) return new Response("Not found", { status: 404 });
  const target = path.join(LOCAL_MEDIA_ROOT, storeId, file);
  if (!target.startsWith(LOCAL_MEDIA_ROOT + path.sep)) return new Response("Not found", { status: 404 });
  try {
    const data = await fs.readFile(target);
    return new Response(new Uint8Array(data), {
      headers: { "content-type": TYPES[m[1]], "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
