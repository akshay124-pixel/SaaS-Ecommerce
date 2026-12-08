import { Badge, type Tone } from "@/components/ui/badge";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/features/orders/state";
import type { OrderStatus, PaymentStatus } from "@/models/commerce";

const ORDER_TONE: Record<string, Tone> = {
  PLACED: "info",
  CONFIRMED: "brand",
  PROCESSING: "brand",
  PACKED: "brand",
  SHIPPED: "info",
  OUT_FOR_DELIVERY: "info",
  DELIVERED: "success",
  CANCELLED: "neutral",
  RETURN_REQUESTED: "warning",
  RETURN_APPROVED: "warning",
  RETURN_REJECTED: "neutral",
  RETURNED: "neutral",
  RTO: "danger",
};
const PAY_TONE: Record<string, Tone> = { PENDING: "warning", COLLECTED: "success", FAILED: "danger", REFUND_PENDING: "warning", REFUNDED: "neutral" };

export function OrderStatusBadge({ status }: { status: string }) {
  return (
    <Badge tone={ORDER_TONE[status] ?? "neutral"} dot>
      {ORDER_STATUS_LABEL[status as OrderStatus] ?? status}
    </Badge>
  );
}

export function PaymentStatusBadge({ status }: { status: string }) {
  return <Badge tone={PAY_TONE[status] ?? "neutral"}>{PAYMENT_STATUS_LABEL[status as PaymentStatus] ?? status}</Badge>;
}

export function ProductStatusBadge({ status }: { status: string }) {
  const tone: Tone = status === "ACTIVE" ? "success" : status === "DRAFT" ? "neutral" : "warning";
  return <Badge tone={tone}>{status === "ACTIVE" ? "Active" : status === "DRAFT" ? "Draft" : "Archived"}</Badge>;
}

export function StoreStatusBadge({ status }: { status: string }) {
  const tone: Tone = status === "PUBLISHED" ? "success" : status === "SUSPENDED" ? "danger" : status === "DRAFT" ? "neutral" : "warning";
  return (
    <Badge tone={tone} dot>
      {status === "PUBLISHED" ? "Live" : status.charAt(0) + status.slice(1).toLowerCase()}
    </Badge>
  );
}

export function fmtDateTime(d: Date | string, tz = "Asia/Kolkata") {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: tz }).format(new Date(d));
}
export function fmtDate(d: Date | string, tz = "Asia/Kolkata") {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: tz }).format(new Date(d));
}
