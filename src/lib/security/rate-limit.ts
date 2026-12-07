import "server-only";
import { cache } from "@/lib/cache";
import { AppError } from "@/lib/errors";

/**
 * Fixed-window rate limiter backed by Redis INCR (distributed) or the memory driver in dev.
 * `scope` must include the tenant id for tenant-facing endpoints.
 */
export async function rateLimit(scope: string, limit: number, windowSeconds: number) {
  const bucket = Math.floor(Date.now() / 1000 / windowSeconds);
  const key = `cos:v1:rl:${scope}:${bucket}`;
  const count = await cache().incr(key, windowSeconds);
  if (count > limit) {
    throw new AppError("RATE_LIMITED", "Too many attempts. Please wait a moment and try again.");
  }
  return { remaining: Math.max(0, limit - count) };
}
