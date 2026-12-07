import { afterAll, beforeAll, inject, vi } from "vitest";
import mongoose from "mongoose";

/** Minimal cookie jar standing in for next/headers in service-level tests. */
const jar = new Map<string, string>();
export const testCookies = jar;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers({ "user-agent": "vitest", "x-forwarded-for": "127.0.0.1" }),
}));

beforeAll(async () => {
  const base = inject("mongoUri");
  const db = `cos_test_${Math.random().toString(36).slice(2, 10)}`;
  const url = new URL(base);
  url.pathname = `/${db}`;
  process.env.MONGODB_URI_OVERRIDE = url.toString();
  const { connectDb } = await import("@/lib/db/connect");
  await connectDb();
  const models = await import("@/models");
  for (const m of Object.values(models)) {
    if (typeof m === "function" && "syncIndexes" in m) await (m as typeof mongoose.Model).syncIndexes();
  }
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
