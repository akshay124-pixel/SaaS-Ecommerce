import type { Metadata } from "next";
import Link from "next/link";
import { Star } from "lucide-react";
import { listReviews } from "@/server/services/review.service";
import { getStore } from "@/server/services/store.service";
import { cn } from "@/lib/ui/cn";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { fmtDate } from "@/components/merchant/status";
import { ReviewModeration } from "@/components/merchant/moderation";
import { pageCtx, withQuery } from "../../../_lib";

export const metadata: Metadata = { title: "Reviews" };

const TABS = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Published" },
  { value: "REJECTED", label: "Hidden" },
  { value: "all", label: "All" },
] as const;

export default async function ReviewsPage({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<{ status?: string }> }) {
  const [{ storeId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await pageCtx(storeId, "store.view", "/reviews");
  const status = TABS.some((t) => t.value === sp.status) ? sp.status! : "PENDING";
  const [reviews, store] = await Promise.all([listReviews(ctx, status === "all" ? undefined : status), getStore(ctx)]);
  const base = `/merchant/${storeId}/reviews`;
  const canModerate = ctx.permissions.has("reviews.manage");
  return (
    <>
      <PageHeader title="Reviews" description="Only verified buyers can review, after delivery. Reviews appear on your store once you publish them." />
      <Card>
        <nav aria-label="Review status" className="flex gap-1 border-b border-border px-3 pt-2">
          {TABS.map((t) => (
            <Link key={t.value} href={withQuery(base, { status: t.value === "PENDING" ? undefined : t.value })} aria-current={status === t.value ? "page" : undefined} className={cn("-mb-px border-b-2 px-3 py-2 text-sm", status === t.value ? "border-brand font-medium" : "border-transparent text-fg-muted hover:text-fg")}>
              {t.label}
            </Link>
          ))}
        </nav>
        {reviews.length ? (
          <ul className="divide-y divide-border">
            {reviews.map((r) => (
              <li key={String(r._id)} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex" aria-label={`${r.rating} out of 5 stars`}>
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Star key={i} className={cn("size-4", i <= r.rating ? "fill-warning text-warning" : "text-border-strong")} aria-hidden />
                      ))}
                    </span>
                    {r.title ? <span className="font-medium">{r.title}</span> : null}
                    {status === "all" ? <Badge>{r.status.toLowerCase()}</Badge> : null}
                  </div>
                  {r.body ? <p className="mt-1 text-sm whitespace-pre-line">{r.body}</p> : null}
                  <p className="mt-1 text-xs text-fg-muted">
                    {r.authorName} on{" "}
                    <Link href={`/merchant/${storeId}/products/${String(r.productId)}`} className="hover:text-fg hover:underline">
                      {r.productName}
                    </Link>{" "}
                    · {fmtDate(r.createdAt, store.timezone)}
                  </p>
                </div>
                {canModerate ? <ReviewModeration storeId={storeId} reviewId={String(r._id)} status={r.status} /> : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<Star />} title={status === "PENDING" ? "No reviews waiting" : "No reviews here"} description="Customers can review products from their account after delivery." />
        )}
      </Card>
    </>
  );
}
