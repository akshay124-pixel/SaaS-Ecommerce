import "server-only";
import mongoose from "mongoose";
import { env } from "@/lib/env";

/**
 * Reusable Mongoose connection. Cached on globalThis so dev hot-reload and serverless
 * warm invocations reuse the pool instead of opening new connections per request.
 */
type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
const g = globalThis as unknown as { __cosMongoose?: Cache };
const cache: Cache = g.__cosMongoose ?? (g.__cosMongoose = { conn: null, promise: null });

mongoose.set("strictQuery", true);
// NoSQL injection: all external input is parsed by Zod into primitives before reaching queries.

export async function connectDb(): Promise<typeof mongoose> {
  if (cache.conn && mongoose.connection.readyState === 1) return cache.conn;
  if (!cache.promise) {
    const uri = process.env.MONGODB_URI_OVERRIDE ?? env.MONGODB_URI;
    cache.promise = mongoose
      .connect(uri, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 8000,
        autoIndex: !env.isProd,
      })
      .catch((err) => {
        cache.promise = null;
        throw err;
      });
  }
  cache.conn = await cache.promise;
  return cache.conn;
}

/** Runs fn inside a MongoDB transaction (requires replica set / Atlas). */
export async function withTransaction<T>(fn: (session: mongoose.ClientSession) => Promise<T>): Promise<T> {
  await connectDb();
  const session = await mongoose.startSession();
  try {
    let result: T | undefined;
    await session.withTransaction(
      async () => {
        result = await fn(session);
      },
      { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } },
    );
    return result as T;
  } finally {
    await session.endSession();
  }
}
