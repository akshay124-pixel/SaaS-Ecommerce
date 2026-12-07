import type { OrderStatus, PaymentStatus } from "@/models/commerce";

/**
 * Order fulfilment state machine. Payment status is tracked separately (COD collection is a
 * distinct event from delivery). Every transition is explicit; anything else is rejected.
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "PACKED", "SHIPPED", "CANCELLED"],
  PROCESSING: ["PACKED", "SHIPPED", "CANCELLED"],
  PACKED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["OUT_FOR_DELIVERY", "DELIVERED", "RTO"],
  OUT_FOR_DELIVERY: ["DELIVERED", "RTO"],
  DELIVERED: ["RETURN_REQUESTED"],
  RETURN_REQUESTED: ["RETURN_APPROVED", "RETURN_REJECTED"],
  RETURN_APPROVED: ["RETURNED"],
  RETURN_REJECTED: [],
  RETURNED: [],
  CANCELLED: [],
  RTO: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Statuses at which stock is still only reserved (not yet physically shipped). */
export const PRE_SHIPMENT: OrderStatus[] = ["PLACED", "CONFIRMED", "PROCESSING", "PACKED"];
export const isPreShipment = (s: OrderStatus) => PRE_SHIPMENT.includes(s);

/** Inventory effect of entering a status (applied exactly once by the order service). */
export function inventoryEffect(to: OrderStatus): "deduct" | "release" | null {
  if (to === "SHIPPED") return "deduct";
  if (to === "CANCELLED") return "release";
  return null;
}

export const PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  PENDING: ["COLLECTED", "FAILED"],
  FAILED: ["COLLECTED"],
  COLLECTED: ["REFUND_PENDING", "REFUNDED"],
  REFUND_PENDING: ["REFUNDED"],
  REFUNDED: [],
};
export function canTransitionPayment(from: PaymentStatus, to: PaymentStatus) {
  return PAYMENT_TRANSITIONS[from]?.includes(to) ?? false;
}

/** COD can only be recorded as collected once the parcel is delivered. */
export function canCollectCod(status: OrderStatus) {
  return ["DELIVERED", "RETURN_REQUESTED", "RETURN_APPROVED", "RETURN_REJECTED", "RETURNED"].includes(status);
}

export const CANCELLATION_ORDER: OrderStatus[] = ["PLACED", "CONFIRMED", "PROCESSING"];
/** Whether a customer may self-cancel given the merchant policy ("cancel until X"). */
export function customerMayCancel(status: OrderStatus, until: "PLACED" | "CONFIRMED" | "PROCESSING" | "NEVER") {
  if (until === "NEVER") return false;
  const idx = CANCELLATION_ORDER.indexOf(status);
  return idx !== -1 && idx <= CANCELLATION_ORDER.indexOf(until);
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: "Placed",
  CONFIRMED: "Confirmed",
  PROCESSING: "Processing",
  PACKED: "Packed",
  SHIPPED: "Shipped",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURN_REQUESTED: "Return requested",
  RETURN_APPROVED: "Return approved",
  RETURN_REJECTED: "Return rejected",
  RETURNED: "Returned",
  RTO: "Returned to origin",
};
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  PENDING: "COD pending",
  COLLECTED: "Collected",
  FAILED: "Collection failed",
  REFUND_PENDING: "Refund pending",
  REFUNDED: "Refunded",
};
