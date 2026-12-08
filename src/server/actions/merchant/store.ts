"use server";

import { z } from "zod";
import { merchant } from "./_run";
import { markInboxRead } from "@/server/services/inbox.service";
import { updateStoreProfile, updateBranding, completeOnboardingStep, setStoreVisibility, ONBOARDING_STEPS, type OnboardingStep } from "@/server/services/store.service";
import { updateSettings } from "@/server/services/settings.service";
import { publishSite } from "@/server/services/site.service";

export async function markInboxReadAction(storeId: string, id: string) {
  return merchant(storeId, "store.view", (ctx) => markInboxRead(ctx, id === "all" ? "all" : String(id)));
}

export async function updateStoreProfileAction(storeId: string, input: unknown) {
  return merchant(storeId, "store.settings", (ctx) => updateStoreProfile(ctx, input));
}

export async function updateBrandingAction(storeId: string, input: unknown) {
  return merchant(storeId, "builder.edit", (ctx) => updateBranding(ctx, input));
}

const SECTIONS = ["business", "social", "shipping", "cod", "checkout", "seo"] as const;
export async function updateSettingsAction(storeId: string, section: string, input: unknown) {
  return merchant(storeId, "store.settings", async (ctx) => {
    const s = z.enum(SECTIONS).parse(section);
    await updateSettings(ctx, s, input);
    // Reviewing shipping/COD anywhere counts as the "commerce" setup step on the launch checklist.
    if (s === "shipping" || s === "cod") await completeOnboardingStep(ctx, "commerce");
  });
}

export async function completeOnboardingStepAction(storeId: string, step: string) {
  return merchant(storeId, "store.view", (ctx) => completeOnboardingStep(ctx, z.enum(ONBOARDING_STEPS).parse(step) as OnboardingStep));
}

export async function setStoreVisibilityAction(storeId: string, to: string) {
  const target = z.enum(["UNPUBLISHED", "ARCHIVED", "DRAFT"]).parse(to);
  return merchant(storeId, target === "ARCHIVED" ? "store.lifecycle" : "store.publish", (ctx) => setStoreVisibility(ctx, target));
}

export async function publishAction(storeId: string, note: string) {
  return merchant(storeId, "store.publish", (ctx) => publishSite(ctx, String(note ?? "").slice(0, 200)));
}
