import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentCustomer } from "@/server/auth/session";
import { AuthCard } from "@/components/storefront/account-shell";
import { CustomerAuthForm } from "@/components/storefront/commerce";
import { requireOpenSite, safeNext, privateMeta } from "../../_lib";

export const metadata: Metadata = { title: "Create account", ...privateMeta };

export default async function CustomerRegister({ params, searchParams }: { params: Promise<{ site: string }>; searchParams: Promise<{ next?: string }> }) {
  const [{ site }, sp] = await Promise.all([params, searchParams]);
  const { store, ctx, base } = await requireOpenSite(site);
  const next = safeNext(sp.next, base);
  if (await getCurrentCustomer(store.id)) redirect(next);
  return (
    <AuthCard
      title="Create an account"
      subtitle="Track orders, save addresses and check out faster."
      footer={
        <>
          Already have an account?{" "}
          <Link href={`${base}/account/login${sp.next ? `?next=${encodeURIComponent(next)}` : ""}`} className="underline">
            Sign in
          </Link>
        </>
      }
    >
      <CustomerAuthForm kind="register" base={base} next={next} style={ctx.theme.buttons.style} />
    </AuthCard>
  );
}
