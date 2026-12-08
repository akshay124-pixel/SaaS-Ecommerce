import { toErrorPayload, AppError } from "@/lib/errors";
import { requireStoreAccess } from "@/server/context";
import { exportProductsCsv } from "@/server/services/product-csv.service";
import { exportOrdersCsv } from "@/server/services/order.service";
import { exportAnalyticsCsv } from "@/server/services/analytics.service";
import { rateLimit } from "@/lib/security/rate-limit";

/**
 * CSV downloads. GET is safe here: exports are read-only (they only write an audit entry), the
 * session cookie is SameSite=Lax and every export re-checks membership + the "exports" permission.
 */
export async function GET(req: Request, { params }: { params: Promise<{ storeId: string; kind: string }> }) {
  const { storeId, kind } = await params;
  try {
    const ctx = await requireStoreAccess(storeId, "exports");
    await rateLimit(`export:${ctx.userId}`, 30, 600);
    const sp = new URL(req.url).searchParams;
    const q = Object.fromEntries(["status", "payment", "q", "from", "to", "preset"].map((k) => [k, sp.get(k) ?? undefined]));
    let csv: string;
    if (kind === "products") csv = await exportProductsCsv(ctx);
    else if (kind === "orders") csv = await exportOrdersCsv(ctx, q);
    else if (kind === "analytics") csv = await exportAnalyticsCsv(ctx, q);
    else throw new AppError("NOT_FOUND", "Unknown export");
    const date = new Date().toISOString().slice(0, 10);
    return new Response("\uFEFF" + csv, {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${kind}-${date}.csv"`, "cache-control": "no-store" },
    });
  } catch (err) {
    const { status, message } = toErrorPayload(err);
    return new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
}
