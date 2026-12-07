import type { StoreStatus } from "@/models/platform";

/** Store lifecycle transitions. SUSPENDED/restore are platform-admin only. */
export const STORE_TRANSITIONS: Record<StoreStatus, StoreStatus[]> = {
  DRAFT: ["PUBLISHED", "ARCHIVED", "SUSPENDED"],
  PUBLISHED: ["UNPUBLISHED", "SUSPENDED", "ARCHIVED"],
  UNPUBLISHED: ["PUBLISHED", "ARCHIVED", "SUSPENDED"],
  SUSPENDED: ["DRAFT", "PUBLISHED", "UNPUBLISHED"], // restore returns to previous state
  ARCHIVED: ["DRAFT"],
};
export function canStoreTransition(from: StoreStatus, to: StoreStatus) {
  return STORE_TRANSITIONS[from]?.includes(to) ?? false;
}
/** Only published, non-suspended stores are publicly visible and accept orders. */
export const isStorePublic = (s: StoreStatus) => s === "PUBLISHED";
export const acceptsOrders = (s: StoreStatus) => s === "PUBLISHED";

export const STORE_STATUS_LABEL: Record<StoreStatus, string> = {
  DRAFT: "Draft",
  PUBLISHED: "Live",
  UNPUBLISHED: "Unpublished",
  SUSPENDED: "Suspended",
  ARCHIVED: "Archived",
};
