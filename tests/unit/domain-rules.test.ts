import { describe, expect, it } from "vitest";
import { canTransition, inventoryEffect, canCollectCod, customerMayCancel, canTransitionPayment } from "@/features/orders/state";
import { canStoreTransition, acceptsOrders } from "@/features/stores/lifecycle";
import { effectiveStatus, effectiveFeatures, canOperate, withinLimit } from "@/features/subscriptions/entitlements";
import { generateCombinations, normalizeOptions, optionKey, MAX_VARIANTS } from "@/features/products/variants";
import { ROLE_PERMISSIONS, roleHas, assignableRoles } from "@/config/permissions";

describe("order state machine", () => {
  it("allows only explicit transitions", () => {
    expect(canTransition("PLACED", "CONFIRMED")).toBe(true);
    expect(canTransition("PLACED", "DELIVERED")).toBe(false);
    expect(canTransition("SHIPPED", "CANCELLED")).toBe(false);
    expect(canTransition("CANCELLED", "PLACED")).toBe(false);
    expect(canTransition("DELIVERED", "RETURN_REQUESTED")).toBe(true);
    expect(canTransition("RETURN_APPROVED", "RETURNED")).toBe(true);
  });
  it("maps inventory effects", () => {
    expect(inventoryEffect("SHIPPED")).toBe("deduct");
    expect(inventoryEffect("CANCELLED")).toBe("release");
    expect(inventoryEffect("DELIVERED")).toBeNull();
  });
  it("only allows COD collection after delivery", () => {
    expect(canCollectCod("SHIPPED")).toBe(false);
    expect(canCollectCod("DELIVERED")).toBe(true);
    expect(canTransitionPayment("PENDING", "COLLECTED")).toBe(true);
    expect(canTransitionPayment("COLLECTED", "COLLECTED")).toBe(false);
    expect(canTransitionPayment("PENDING", "REFUNDED")).toBe(false);
  });
  it("respects the merchant cancellation policy", () => {
    expect(customerMayCancel("PLACED", "CONFIRMED")).toBe(true);
    expect(customerMayCancel("PROCESSING", "CONFIRMED")).toBe(false);
    expect(customerMayCancel("PLACED", "NEVER")).toBe(false);
    expect(customerMayCancel("SHIPPED", "PROCESSING")).toBe(false);
  });
});

describe("store lifecycle", () => {
  it("defines allowed transitions", () => {
    expect(canStoreTransition("DRAFT", "PUBLISHED")).toBe(true);
    expect(canStoreTransition("ARCHIVED", "PUBLISHED")).toBe(false);
    expect(canStoreTransition("SUSPENDED", "PUBLISHED")).toBe(true);
    expect(acceptsOrders("SUSPENDED")).toBe(false);
    expect(acceptsOrders("PUBLISHED")).toBe(true);
  });
});

describe("subscription entitlements", () => {
  const features = { customDomain: true, premiumThemes: true, advancedAnalytics: true, advancedBuilder: false, staffAccounts: true, csvImport: true };
  const limits = { products: 10, staff: 1, storageMb: 100, pages: 10 };
  const now = new Date("2026-06-15");
  it("expires trials and active periods with grace", () => {
    expect(effectiveStatus({ status: "TRIALING", trialEndsAt: new Date("2026-06-10"), currentPeriodEnd: null, graceEndsAt: null }, now)).toBe("EXPIRED");
    expect(effectiveStatus({ status: "TRIALING", trialEndsAt: new Date("2026-06-20"), currentPeriodEnd: null, graceEndsAt: null }, now)).toBe("TRIALING");
    expect(effectiveStatus({ status: "ACTIVE", trialEndsAt: null, currentPeriodEnd: new Date("2026-06-10"), graceEndsAt: new Date("2026-06-17") }, now)).toBe("PAST_DUE");
    expect(effectiveStatus({ status: "ACTIVE", trialEndsAt: null, currentPeriodEnd: new Date("2026-06-10"), graceEndsAt: new Date("2026-06-12") }, now)).toBe("EXPIRED");
  });
  it("removes paid features when expired, without touching limits/data", () => {
    const f = effectiveFeatures({ status: "EXPIRED", trialEndsAt: null, currentPeriodEnd: null, graceEndsAt: null, features, limits }, now);
    expect(f.customDomain).toBe(false);
    expect(canOperate("PAST_DUE")).toBe(true);
    expect(canOperate("EXPIRED")).toBe(false);
  });
  it("checks limits (negative = unlimited)", () => {
    expect(withinLimit(9, 10)).toBe(true);
    expect(withinLimit(10, 10)).toBe(false);
    expect(withinLimit(1e6, -1)).toBe(true);
  });
});

describe("variants", () => {
  it("normalises options and builds combinations", () => {
    const opts = normalizeOptions([{ name: " Size ", values: ["S", "M", "m", ""] }, { name: "Color", values: ["Red", "Blue"] }, { name: "size", values: ["X"] }]);
    expect(opts).toEqual([{ name: "Size", values: ["S", "M"] }, { name: "Color", values: ["Red", "Blue"] }]);
    expect(generateCombinations(opts)).toHaveLength(4);
    expect(generateCombinations([])).toEqual([[]]);
    expect(optionKey(["Red", "M"])).toBe("red|m");
    expect(optionKey([])).toBe("__default__");
  });
  it("caps variant explosion", () => {
    const big = [{ name: "A", values: Array.from({ length: 20 }, (_, i) => `a${i}`) }, { name: "B", values: Array.from({ length: 20 }, (_, i) => `b${i}`) }];
    expect(() => generateCombinations(big)).toThrow(String(MAX_VARIANTS));
  });
});

describe("RBAC", () => {
  it("grants permissions by role", () => {
    expect(roleHas("STORE_OWNER", "subscription.manage")).toBe(true);
    expect(roleHas("STORE_ADMIN", "subscription.manage")).toBe(false);
    expect(roleHas("ANALYST", "orders.edit")).toBe(false);
    expect(roleHas("ORDER_MANAGER", "products.edit")).toBe(false);
    expect(roleHas("PRODUCT_MANAGER", "inventory.edit")).toBe(true);
    expect(ROLE_PERMISSIONS.ANALYST).toContain("analytics.view");
  });
  it("prevents privilege escalation through invitations", () => {
    expect(assignableRoles("STORE_OWNER")).not.toContain("STORE_OWNER");
    expect(assignableRoles("STORE_ADMIN")).not.toContain("STORE_ADMIN");
    expect(assignableRoles("STORE_MANAGER")).toEqual([]);
  });
});
