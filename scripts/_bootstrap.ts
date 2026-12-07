/** Shared helpers for CLI scripts. Loads .env.local/.env without printing secrets. */
import fs from "node:fs";

for (const file of [".env.local", ".env"]) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

export function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return undefined;
  const v = process.argv[i + 1];
  return v && !v.startsWith("--") ? v : "true";
}

/** Host part of the DB URI, never the credentials. */
export function dbHost(): string {
  const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27027/commerceos?replicaSet=rs0";
  try {
    return new URL(uri.replace(/^mongodb\+srv:/, "http:").replace(/^mongodb:/, "http:")).host.split(",")[0];
  } catch {
    return "unknown";
  }
}

export function isLocalDb(): boolean {
  return /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(dbHost());
}
