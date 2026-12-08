import "server-only";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

/**
 * Cron endpoints accept only `Authorization: Bearer <CRON_SECRET>`.
 * If CRON_SECRET is not configured the endpoints refuse to run (fail closed).
 */
export function cronAuthorized(req: Request): { ok: true } | { ok: false; status: number; message: string } {
  if (!env.CRON_SECRET || env.CRON_SECRET.length < 16) return { ok: false, status: 503, message: "Cron is not configured (set CRON_SECRET, 16+ characters)" };
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${env.CRON_SECRET}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return { ok: false, status: 401, message: "Unauthorized" };
  return { ok: true };
}
