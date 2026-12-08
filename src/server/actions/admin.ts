"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { runAction, type ActionResult } from "@/lib/errors";
import { requireSuperAdmin, type PlatformAdminCtx } from "@/server/context";
import { suspendStore, restoreStore, setMerchantStatus, savePlan, setPlanStatus, updateThemeDefinition, updatePlatformSettings, updateTicketAdmin } from "@/server/services/platform.service";
import { recordPaymentAndActivate, extendTrial, changePlan } from "@/server/services/subscription.service";

/** Every platform action re-checks the super-admin role from the session; then the page refreshes. */
async function admin<T>(fn: (a: PlatformAdminCtx) => Promise<T>): Promise<ActionResult<T>> {
  const res = await runAction(async () => fn(await requireSuperAdmin()));
  if (res.ok) refresh();
  return res;
}

const id = z.string().regex(/^[a-f0-9]{24}$/);
const reason = z.string().trim().max(500);

export async function suspendStoreAction(storeId: string, why: string) {
  return admin((a) => suspendStore(a, id.parse(storeId), reason.parse(why)));
}
export async function restoreStoreAction(storeId: string, why: string) {
  return admin((a) => restoreStore(a, id.parse(storeId), reason.parse(why)));
}
export async function setMerchantStatusAction(userId: string, status: string, why: string) {
  return admin((a) => setMerchantStatus(a, id.parse(userId), z.enum(["ACTIVE", "SUSPENDED"]).parse(status), reason.parse(why)));
}
export async function savePlanAction(planId: string | null, input: unknown) {
  return admin((a) => savePlan(a, planId ? id.parse(planId) : null, input));
}
export async function setPlanStatusAction(planId: string, status: string) {
  return admin((a) => setPlanStatus(a, id.parse(planId), z.enum(["ACTIVE", "ARCHIVED"]).parse(status)));
}
export async function updateThemeAction(themeId: string, patch: unknown) {
  return admin((a) => updateThemeDefinition(a, z.string().max(40).parse(themeId), patch as { enabled?: boolean; premium?: boolean; deprecated?: boolean }));
}
export async function updatePlatformSettingsAction(input: unknown) {
  return admin((a) => updatePlatformSettings(a, input));
}
export async function updateTicketAction(ticketId: string, input: unknown) {
  return admin((a) => updateTicketAdmin(a, id.parse(ticketId), input));
}
export async function recordPaymentAction(storeId: string, input: unknown) {
  return admin((a) => recordPaymentAndActivate(a, id.parse(storeId), input));
}
export async function extendTrialAction(storeId: string, days: number, why: string) {
  return admin((a) => extendTrial(a, id.parse(storeId), Number(days), reason.parse(why)));
}
export async function changePlanAction(storeId: string, planCode: string, why: string) {
  return admin((a) => changePlan(a, id.parse(storeId), z.string().max(40).parse(planCode), reason.parse(why)));
}
