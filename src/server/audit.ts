import "server-only";
import { AuditLog } from "@/models";

export type AuditInput = {
  storeId?: string | null;
  category?: "STORE" | "PLATFORM" | "SECURITY";
  actorId?: string | null;
  actorType: "MERCHANT" | "PLATFORM_ADMIN" | "CUSTOMER" | "SYSTEM" | "ANONYMOUS";
  action: string;
  targetType?: string;
  targetId?: string;
  reason?: string;
  metadata?: Record<string, unknown>;
  ip?: string | null;
};

/** Append-only audit trail. Never include secrets, passwords or tokens in metadata. */
export async function audit(entry: AuditInput, session?: import("mongoose").ClientSession) {
  try {
    await AuditLog.create([{ category: "STORE", ...entry }], session ? { session } : undefined);
  } catch (err) {
    if (session) throw err; // inside a transaction the audit record is part of the unit of work
    console.error("[audit] failed to write", entry.action, err);
  }
}
