import "server-only";
import { notFound } from "next/navigation";
import { requireSuperAdmin } from "@/server/context";
import { AppError } from "@/lib/errors";

/** Page-level guard (the layout also checks; pages re-check because layouts don't wrap data fetching). */
export async function adminCtx() {
  try {
    return await requireSuperAdmin();
  } catch (e) {
    if (e instanceof AppError) notFound();
    throw e;
  }
}

export const fmtDate = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—");
export const fmtDateTime = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : "—");

/** Maps a service NOT_FOUND (unknown or malformed id) to the 404 page. */
export function nf(e: unknown): never {
  if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
  throw e;
}
