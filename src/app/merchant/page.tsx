import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Store as StoreIcon } from "lucide-react";
import { requireUser } from "@/server/context";
import { listStoresForUser } from "@/server/services/store.service";
import { ROLE_LABELS, type StoreRole } from "@/config/permissions";
import { Logo } from "@/components/platform/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Your stores" };

export default async function StoresPage() {
  const user = await requireUser();
  const stores = await listStoresForUser(user.id);
  if (!stores.length) redirect(user.isSuperAdmin ? "/admin" : "/merchant/new");
  if (stores.length === 1) redirect(`/merchant/${stores[0].id}`);
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <Logo href="/merchant" />
      <div className="mt-10 mb-6 flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Your stores</h1>
          <p className="mt-1 text-sm text-fg-muted">Choose a store to manage.</p>
        </div>
        <Button asChild variant="outline">
          <Link href="/merchant/new">
            <Plus /> New store
          </Link>
        </Button>
      </div>
      <ul className="space-y-2">
        {stores.map((s) => (
          <li key={s.id}>
            <Link href={`/merchant/${s.id}`} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4 shadow-card transition-colors hover:border-border-strong">
              <span className="grid size-10 place-items-center overflow-hidden rounded-lg bg-brand-soft text-brand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {s.logoUrl ? <img src={s.logoUrl} alt="" className="size-full object-contain" /> : <StoreIcon className="size-5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{s.name}</span>
                <span className="block text-sm text-fg-muted">
                  {s.slug} · {ROLE_LABELS[s.role as StoreRole]}
                </span>
              </span>
              <Badge tone={s.status === "PUBLISHED" ? "success" : s.status === "SUSPENDED" ? "danger" : "neutral"}>{s.status.toLowerCase()}</Badge>
              {user.lastStoreId === s.id ? <Badge tone="brand">Last used</Badge> : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
