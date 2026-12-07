import "server-only";
import { CROSS } from "@/lib/db/tenant-plugin";
import { resolveTxt, resolveCname } from "node:dns/promises";
import { Types } from "mongoose";
import { AppError, isMongoDuplicate } from "@/lib/errors";
import { env } from "@/lib/env";
import { randomToken } from "@/lib/auth/password";
import { invalidateTenant } from "@/lib/cache";
import { rateLimit } from "@/lib/security/rate-limit";
import { validateCustomDomain } from "@/lib/tenancy/hostname";
import { DomainMapping } from "@/models";
import { assertPermission, oid, type MerchantCtx } from "@/server/context";
import { audit } from "@/server/audit";
import { assertFeature } from "./entitlement.service";
import { forgetSiteKey } from "./storefront.service";

/**
 * Custom domains.
 *  1. Merchant adds a hostname → PENDING claim with a random verification token.
 *  2. Merchant creates TXT  _commerceos-verify.<host> = commerceos-verify=<token>
 *     and points the host at the platform (CNAME to the platform target).
 *  3. Verify → we resolve the TXT record; on match the mapping becomes VERIFIED and only then
 *     does the storefront resolver serve the store on that host.
 * Hosting-provider registration (SSL) is attempted only when VERCEL_* credentials exist and is
 * reported separately (providerStatus/sslStatus). Nothing is reported as live unless verified.
 */
export const VERIFY_PREFIX = "_commerceos-verify";
const MAX_DOMAINS = 3;
const STALE_CLAIM_DAYS = 7;

export function cnameTarget() {
  return process.env.DOMAIN_CNAME_TARGET || "cname.vercel-dns.com";
}

export async function listDomains(ctx: MerchantCtx) {
  assertPermission(ctx, "store.view");
  const items = await DomainMapping.find({ storeId: ctx.storeOid, status: { $ne: "REMOVED" } }).sort({ createdAt: 1 }).lean();
  return items.map((d) => ({ id: String(d._id), hostname: d.hostname, status: d.status, isPrimary: d.isPrimary, verificationToken: d.verificationToken, verifiedAt: d.verifiedAt?.toISOString() ?? null, lastCheckError: d.lastCheckError, providerStatus: d.providerStatus, sslStatus: d.sslStatus, txtName: `${VERIFY_PREFIX}.${d.hostname}`, txtValue: `commerceos-verify=${d.verificationToken}` }));
}

export async function addDomain(ctx: MerchantCtx, input: string) {
  assertPermission(ctx, "domains.manage");
  await assertFeature(ctx.storeId, "customDomain", "Custom domains");
  const v = validateCustomDomain(input, env.platformHost);
  if ("error" in v) throw new AppError("VALIDATION", v.error, { hostname: v.error });
  const count = await DomainMapping.countDocuments({ storeId: ctx.storeOid, status: { $ne: "REMOVED" } });
  if (count >= MAX_DOMAINS) throw new AppError("LIMIT_EXCEEDED", `You can connect up to ${MAX_DOMAINS} domains`);
  // Abandoned unverified claims by other stores expire so they cannot squat a domain.
  await DomainMapping.updateMany(
    { hostname: v.host, status: { $in: ["PENDING", "FAILED"] }, createdAt: { $lt: new Date(Date.now() - STALE_CLAIM_DAYS * 86400_000) } },
    { $set: { status: "REMOVED" } },
  ).setOptions(CROSS);
  try {
    const d = await DomainMapping.create({ storeId: ctx.storeOid, hostname: v.host, verificationToken: randomToken(18) });
    await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "domain.added", metadata: { hostname: v.host } });
    return { id: String(d._id) };
  } catch (err) {
    if (isMongoDuplicate(err)) throw new AppError("CONFLICT", "This domain is already connected to a store", { hostname: "Already connected" });
    throw err;
  }
}

async function lookupTxt(name: string): Promise<string[]> {
  try {
    return (await resolveTxt(name)).map((r) => r.join(""));
  } catch {
    return [];
  }
}

async function registerWithHost(hostname: string): Promise<string> {
  if (!env.VERCEL_API_TOKEN || !env.VERCEL_PROJECT_ID) return "NOT_CONFIGURED";
  const team = env.VERCEL_TEAM_ID ? `?teamId=${encodeURIComponent(env.VERCEL_TEAM_ID)}` : "";
  try {
    const res = await fetch(`https://api.vercel.com/v10/projects/${encodeURIComponent(env.VERCEL_PROJECT_ID)}/domains${team}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.VERCEL_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: hostname }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok || res.status === 409) return "REGISTERED";
    return `ERROR_${res.status}`;
  } catch {
    return "ERROR_NETWORK";
  }
}

export async function verifyDomain(ctx: MerchantCtx, id: string) {
  assertPermission(ctx, "domains.manage");
  await rateLimit(`domain-verify:${ctx.storeId}`, 20, 3600);
  const d = await DomainMapping.findOne({ _id: oid(id), storeId: ctx.storeOid, status: { $in: ["PENDING", "FAILED", "VERIFIED"] } }).lean();
  if (!d) throw new AppError("NOT_FOUND", "Domain not found");
  const records = await lookupTxt(`${VERIFY_PREFIX}.${d.hostname}`);
  const ok = records.includes(`commerceos-verify=${d.verificationToken}`);
  if (!ok) {
    await DomainMapping.updateOne({ _id: d._id, storeId: ctx.storeOid }, { $set: { status: d.status === "VERIFIED" ? "VERIFIED" : "FAILED", lastCheckedAt: new Date(), lastCheckError: records.length ? "TXT record found but the value does not match" : "TXT record not found yet (DNS changes can take up to 48 hours)" } });
    return { verified: false };
  }
  const providerStatus = await registerWithHost(d.hostname);
  let cnameOk = false;
  try {
    cnameOk = (await resolveCname(d.hostname)).some((c) => c.toLowerCase().replace(/\.$/, "") === cnameTarget());
  } catch {
    cnameOk = false;
  }
  const hasPrimary = await DomainMapping.exists({ storeId: ctx.storeOid, status: "VERIFIED", isPrimary: true, _id: { $ne: d._id } });
  await DomainMapping.updateOne(
    { _id: d._id, storeId: ctx.storeOid },
    { $set: { status: "VERIFIED", verifiedAt: d.verifiedAt ?? new Date(), lastCheckedAt: new Date(), lastCheckError: cnameOk ? null : `Ownership verified. Point a CNAME record for ${d.hostname} to ${cnameTarget()} so traffic reaches your store.`, providerStatus, sslStatus: providerStatus === "REGISTERED" ? "PENDING" : "UNKNOWN", isPrimary: d.isPrimary || !hasPrimary } },
  );
  await forgetSiteKey({ host: d.hostname });
  await invalidateTenant(ctx.storeId);
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "domain.verified", metadata: { hostname: d.hostname, providerStatus } });
  return { verified: true };
}

export async function setPrimaryDomain(ctx: MerchantCtx, id: string) {
  assertPermission(ctx, "domains.manage");
  const d = await DomainMapping.findOne({ _id: oid(id), storeId: ctx.storeOid, status: "VERIFIED" }).lean();
  if (!d) throw new AppError("BAD_REQUEST", "Only verified domains can be primary");
  await DomainMapping.updateMany({ storeId: ctx.storeOid }, { $set: { isPrimary: false } });
  await DomainMapping.updateOne({ _id: d._id, storeId: ctx.storeOid }, { $set: { isPrimary: true } });
  await invalidateTenant(ctx.storeId);
}

export async function removeDomain(ctx: MerchantCtx, id: string) {
  assertPermission(ctx, "domains.manage");
  const d = await DomainMapping.findOneAndUpdate({ _id: oid(id), storeId: ctx.storeOid, status: { $ne: "REMOVED" } }, { $set: { status: "REMOVED", isPrimary: false } }).lean();
  if (!d) throw new AppError("NOT_FOUND", "Domain not found");
  await forgetSiteKey({ host: d.hostname });
  await invalidateTenant(ctx.storeId);
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: "domain.removed", metadata: { hostname: d.hostname } });
}

export type { Types };
