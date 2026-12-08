import { NextResponse } from "next/server";
import { connectDb } from "@/lib/db/connect";
import { cronAuthorized } from "@/lib/security/cron";
import { processNotificationQueue } from "@/server/services/notification.service";

export const dynamic = "force-dynamic";

/** Retries queued notification emails that are due (backoff is handled by the service). */
export async function GET(req: Request) {
  const auth = cronAuthorized(req);
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status });
  await connectDb();
  const processed = await processNotificationQueue(100);
  return NextResponse.json({ processed }, { headers: { "Cache-Control": "no-store" } });
}
