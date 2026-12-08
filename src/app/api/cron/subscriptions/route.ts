import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/security/cron";
import { runSubscriptionSweep } from "@/server/services/subscription.service";

export const dynamic = "force-dynamic";

/** Moves ended trials to EXPIRED and lapsed paid periods through PAST_DUE → EXPIRED, emailing the owner on each change. Idempotent. */
export async function GET(req: Request) {
  const auth = cronAuthorized(req);
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status });
  const result = await runSubscriptionSweep();
  return NextResponse.json({ ok: true, result: result ?? null }, { headers: { "Cache-Control": "no-store" } });
}
