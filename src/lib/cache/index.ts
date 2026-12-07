import "server-only";
import Redis from "ioredis";
import { env } from "@/lib/env";

/**
 * Key/value cache + atomic counters.
 *
 * Production: Redis (REDIS_URL). Development/test without Redis: a process-local in-memory
 * store. The memory driver is NOT distributed and is logged as such; it must not be relied
 * on for multi-instance rate limiting in production.
 *
 * All tenant data MUST use keys built with `tenantKey(storeId, ...)` so no two stores can ever
 * share a cache entry.
 */
export interface CacheDriver {
  readonly name: "redis" | "memory";
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  del(...keys: string[]): Promise<void>;
  incr(key: string, ttlSeconds: number): Promise<number>;
  delPrefix(prefix: string): Promise<void>;
}

class MemoryDriver implements CacheDriver {
  readonly name = "memory" as const;
  private store = new Map<string, { v: string; exp: number }>();
  private live(key: string) {
    const e = this.store.get(key);
    if (!e) return null;
    if (e.exp < Date.now()) {
      this.store.delete(key);
      return null;
    }
    return e;
  }
  async get(key: string) {
    return this.live(key)?.v ?? null;
  }
  async set(key: string, value: string, ttl: number) {
    if (this.store.size > 20_000) this.store.clear();
    this.store.set(key, { v: value, exp: Date.now() + ttl * 1000 });
  }
  async del(...keys: string[]) {
    keys.forEach((k) => this.store.delete(k));
  }
  async incr(key: string, ttl: number) {
    const e = this.live(key);
    const n = (e ? Number(e.v) : 0) + 1;
    this.store.set(key, { v: String(n), exp: e?.exp ?? Date.now() + ttl * 1000 });
    return n;
  }
  async delPrefix(prefix: string) {
    for (const k of this.store.keys()) if (k.startsWith(prefix)) this.store.delete(k);
  }
}

class RedisDriver implements CacheDriver {
  readonly name = "redis" as const;
  constructor(private r: Redis) {}
  async get(key: string) {
    return this.r.get(key);
  }
  async set(key: string, value: string, ttl: number) {
    await this.r.set(key, value, "EX", ttl);
  }
  async del(...keys: string[]) {
    if (keys.length) await this.r.del(...keys);
  }
  async incr(key: string, ttl: number) {
    const res = await this.r.multi().incr(key).expire(key, ttl, "NX").exec();
    return Number(res?.[0]?.[1] ?? 0);
  }
  async delPrefix(prefix: string) {
    let cursor = "0";
    do {
      const [next, keys] = await this.r.scan(cursor, "MATCH", `${prefix}*`, "COUNT", 200);
      cursor = next;
      if (keys.length) await this.r.del(...keys);
    } while (cursor !== "0");
  }
}

const g = globalThis as unknown as { __cosCache?: CacheDriver };

export function cache(): CacheDriver {
  if (g.__cosCache) return g.__cosCache;
  if (env.REDIS_URL) {
    const client = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: false });
    client.on("error", (e) => console.error("[redis]", e.message));
    g.__cosCache = new RedisDriver(client);
  } else {
    if (env.isProd) console.warn("[cache] REDIS_URL not set: using in-memory cache (not distributed)");
    g.__cosCache = new MemoryDriver();
  }
  return g.__cosCache;
}

const NS = "cos:v1";
export const tenantKey = (storeId: string, ...parts: string[]) => `${NS}:t:${storeId}:${parts.join(":")}`;
export const platformKey = (...parts: string[]) => `${NS}:p:${parts.join(":")}`;

export async function cached<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const c = cache();
  try {
    const hit = await c.get(key);
    if (hit !== null) return JSON.parse(hit) as T;
  } catch (e) {
    console.error("[cache] read failed", e);
  }
  const value = await load();
  try {
    await c.set(key, JSON.stringify(value), ttlSeconds);
  } catch (e) {
    console.error("[cache] write failed", e);
  }
  return value;
}

/** Invalidate every cached entry belonging to one store. */
export async function invalidateTenant(storeId: string) {
  await cache().delPrefix(`${NS}:t:${storeId}:`);
}
