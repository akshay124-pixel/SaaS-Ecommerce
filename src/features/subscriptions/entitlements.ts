import type { SubscriptionStatus } from "@/models/platform";

export type PlanFeatures = {
  customDomain: boolean;
  premiumThemes: boolean;
  advancedAnalytics: boolean;
  advancedBuilder: boolean;
  staffAccounts: boolean;
  csvImport: boolean;
};
export type PlanLimits = { products: number; staff: number; storageMb: number; pages: number };

export type SubscriptionState = {
  status: SubscriptionStatus;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  graceEndsAt: Date | null;
  features: PlanFeatures;
  limits: PlanLimits;
};

/** Effective status at `now`, accounting for elapsed trial / period / grace windows. */
export function effectiveStatus(s: Pick<SubscriptionState, "status" | "trialEndsAt" | "currentPeriodEnd" | "graceEndsAt">, now = new Date()): SubscriptionStatus {
  if (s.status === "SUSPENDED" || s.status === "CANCELLED" || s.status === "EXPIRED") return s.status;
  if (s.status === "TRIALING") return s.trialEndsAt && now > s.trialEndsAt ? "EXPIRED" : "TRIALING";
  if (s.status === "ACTIVE") {
    if (s.currentPeriodEnd && now > s.currentPeriodEnd) {
      return s.graceEndsAt && now <= s.graceEndsAt ? "PAST_DUE" : "EXPIRED";
    }
    return "ACTIVE";
  }
  if (s.status === "PAST_DUE") return s.graceEndsAt && now > s.graceEndsAt ? "EXPIRED" : "PAST_DUE";
  return s.status;
}

/** Whether the merchant can make changes that consume plan resources. */
export function canOperate(status: SubscriptionStatus): boolean {
  return status === "TRIALING" || status === "ACTIVE" || status === "PAST_DUE";
}

/** Whether the storefront may accept new orders under this subscription status. */
export function storefrontOpen(status: SubscriptionStatus): boolean {
  return status === "TRIALING" || status === "ACTIVE" || status === "PAST_DUE";
}

export const NO_FEATURES: PlanFeatures = { customDomain: false, premiumThemes: false, advancedAnalytics: false, advancedBuilder: false, staffAccounts: false, csvImport: false };

/** Expired/cancelled subscriptions keep data but lose paid features (no deletion on downgrade). */
export function effectiveFeatures(s: SubscriptionState, now = new Date()): PlanFeatures {
  return canOperate(effectiveStatus(s, now)) ? s.features : NO_FEATURES;
}

export function withinLimit(current: number, limit: number, adding = 1): boolean {
  return limit < 0 || current + adding <= limit; // negative = unlimited
}

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  TRIALING: "Trial",
  ACTIVE: "Active",
  PAST_DUE: "Past due",
  EXPIRED: "Expired",
  CANCELLED: "Cancelled",
  SUSPENDED: "Suspended",
};
