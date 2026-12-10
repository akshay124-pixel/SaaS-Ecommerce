import "server-only";
import { z } from "zod";
import { hostFromConfig } from "@/lib/tenancy/hostname";

/**
 * Centralised, validated server environment.
 * Required values fail fast in production; development gets safe local defaults.
 */
const isProd = process.env.NODE_ENV === "production";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  PLATFORM_DOMAIN: z.string().default("localhost:3000"),
  MONGODB_URI: z.string().min(1).default("mongodb://127.0.0.1:27027/commerceos?replicaSet=rs0"),
  REDIS_URL: z.string().optional(),
  SESSION_SECRET: z.string().min(32).default("dev-only-insecure-session-secret-change-me-0000"),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  MEDIA_DRIVER: z.enum(["cloudinary", "local"]).optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("Start Now <no-reply@localhost>"),
  CRON_SECRET: z.string().optional(),
  VERCEL_API_TOKEN: z.string().optional(),
  VERCEL_PROJECT_ID: z.string().optional(),
  VERCEL_TEAM_ID: z.string().optional(),
  ALLOW_LOCAL_MEDIA_IN_PRODUCTION: z.enum(["true", "false"]).default("false"),
});

function load() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error("Invalid environment configuration: " + parsed.error.message);
  }
  const env = parsed.data;
  if (isProd) {
    const missing: string[] = [];
    if (!process.env.MONGODB_URI) missing.push("MONGODB_URI");
    if (!process.env.SESSION_SECRET) missing.push("SESSION_SECRET");
    if (!process.env.APP_URL) missing.push("APP_URL");
    if (!process.env.PLATFORM_DOMAIN) missing.push("PLATFORM_DOMAIN");
    // Build step (next build) runs with NODE_ENV=production but without runtime secrets.
    if (missing.length && process.env.NEXT_PHASE !== "phase-production-build") {
      throw new Error(`Missing required production environment variables: ${missing.join(", ")}`);
    }
  }
  const cloudinaryConfigured = Boolean(
    env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET,
  );
  return {
    ...env,
    isProd,
    cloudinaryConfigured,
    mediaDriver: env.MEDIA_DRIVER ?? (cloudinaryConfigured ? "cloudinary" : "local"),
    platformHost: hostFromConfig(env.PLATFORM_DOMAIN) ?? "localhost:3000",
  } as const;
}

export const env = load();
