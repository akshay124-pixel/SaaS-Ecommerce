/**
 * Store-level RBAC. Roles map to explicit permissions; services check permissions, never roles.
 */
export const STORE_ROLES = [
  "STORE_OWNER",
  "STORE_ADMIN",
  "STORE_MANAGER",
  "ORDER_MANAGER",
  "PRODUCT_MANAGER",
  "ANALYST",
] as const;
export type StoreRole = (typeof STORE_ROLES)[number];

export const PERMISSIONS = [
  "store.view",
  "store.settings",
  "store.publish",
  "store.lifecycle",
  "builder.edit",
  "products.view",
  "products.edit",
  "inventory.edit",
  "orders.view",
  "orders.edit",
  "customers.view",
  "customers.edit",
  "discounts.edit",
  "reviews.manage",
  "analytics.view",
  "media.edit",
  "staff.manage",
  "domains.manage",
  "subscription.manage",
  "exports",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ALL = [...PERMISSIONS] as Permission[];

export const ROLE_PERMISSIONS: Record<StoreRole, readonly Permission[]> = {
  STORE_OWNER: ALL,
  STORE_ADMIN: ALL.filter((p) => p !== "subscription.manage" && p !== "store.lifecycle"),
  STORE_MANAGER: [
    "store.view", "store.settings", "builder.edit", "products.view", "products.edit", "inventory.edit",
    "orders.view", "orders.edit", "customers.view", "customers.edit", "discounts.edit", "reviews.manage",
    "analytics.view", "media.edit", "exports",
  ],
  ORDER_MANAGER: ["store.view", "orders.view", "orders.edit", "customers.view", "products.view", "exports"],
  PRODUCT_MANAGER: ["store.view", "products.view", "products.edit", "inventory.edit", "media.edit", "reviews.manage"],
  ANALYST: ["store.view", "analytics.view", "orders.view", "products.view", "customers.view", "exports"],
};

export function roleHas(role: StoreRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export const ROLE_LABELS: Record<StoreRole, string> = {
  STORE_OWNER: "Owner",
  STORE_ADMIN: "Admin",
  STORE_MANAGER: "Manager",
  ORDER_MANAGER: "Order manager",
  PRODUCT_MANAGER: "Product manager",
  ANALYST: "Analyst",
};

/** Roles an inviter may assign: owners can assign anything but OWNER; admins cannot create admins. */
export function assignableRoles(actor: StoreRole): StoreRole[] {
  if (actor === "STORE_OWNER") return STORE_ROLES.filter((r) => r !== "STORE_OWNER");
  if (actor === "STORE_ADMIN") return ["STORE_MANAGER", "ORDER_MANAGER", "PRODUCT_MANAGER", "ANALYST"];
  return [];
}
