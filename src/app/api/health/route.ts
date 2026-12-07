import mongoose from "mongoose";
import { connectDb } from "@/lib/db/connect";
import { cache } from "@/lib/cache";

export const dynamic = "force-dynamic";

/** Liveness + readiness. Reports dependency status without leaking configuration. */
export async function GET() {
  const checks: Record<string, "ok" | "fail" | "memory"> = {};
  try {
    await connectDb();
    await mongoose.connection.db!.admin().ping();
    checks.database = "ok";
  } catch {
    checks.database = "fail";
  }
  try {
    const c = cache();
    await c.set("cos:health", "1", 5);
    checks.cache = process.env.REDIS_URL ? "ok" : "memory";
  } catch {
    checks.cache = "fail";
  }
  const ok = checks.database === "ok" && checks.cache !== "fail";
  return Response.json({ status: ok ? "ok" : "degraded", checks, time: new Date().toISOString() }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
