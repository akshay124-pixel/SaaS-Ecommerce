import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentCustomer } from "@/server/auth/session";
import { AuthCard } from "@/components/storefront/account-shell";
import { CustomerAuthForm } from "@/components/storefront/commerce";
import { requireOpenSite, safeNext, privateMeta } from "../../_lib";

export const metadata: Metadata = { title: "Sign in", ...privateMeta };

export default async function CustomerLogin({ params, searchParams }: { params: Promise<{ site: string }>; searchParams: Promise<{ next?: string }> }) {
  const [{ site }, sp] = await Promise.all([params, searchParams]);
  const { store, ctx, base } = await requireOpenSite(site);
  const next = safeNext(sp.next, base);
  if (await getCurrentCustomer(store.id)) redirect(next);
  return (
    <AuthCard
      title="Sign in"
      subtitle={`Welcome back to ${store.name}.`}
      footer={
        <>
          New here?{" "}
          <Link href={`${base}/account/register${sp.next ? `?next=${encodeURIComponent(next)}` : ""}`} className="underline">
            Create an account
          </Link>
        </>
      }
    >
      <CustomerAuthForm kind="login" base={base} next={next} style={ctx.theme.buttons.style} />
    </AuthCard>
  );
}
