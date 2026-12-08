import { Badge } from "@/components/ui/badge";
import { SUBSCRIPTION_STATUS_LABEL } from "@/features/subscriptions/entitlements";
import type { SubscriptionStatus } from "@/models/platform";

const STORE_TONE: Record<string, "success" | "warning" | "danger" | "neutral" | "info"> = { PUBLISHED: "success", DRAFT: "neutral", UNPUBLISHED: "warning", SUSPENDED: "danger", ARCHIVED: "neutral" };
const SUB_TONE: Record<SubscriptionStatus, "success" | "warning" | "danger" | "neutral" | "info"> = { TRIALING: "info", ACTIVE: "success", PAST_DUE: "warning", EXPIRED: "danger", CANCELLED: "neutral", SUSPENDED: "danger" };

export const StoreStatusBadge = ({ status }: { status: string }) => <Badge tone={STORE_TONE[status] ?? "neutral"}>{status.charAt(0) + status.slice(1).toLowerCase()}</Badge>;
export const SubStatusBadge = ({ status }: { status: SubscriptionStatus | null }) => (status ? <Badge tone={SUB_TONE[status]}>{SUBSCRIPTION_STATUS_LABEL[status]}</Badge> : <span className="text-fg-subtle">—</span>);
