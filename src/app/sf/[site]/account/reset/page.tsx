import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/storefront/account-shell";
import { CustomerResetForm } from "@/components/storefront/commerce";
import { requireOpenSite, privateMeta } from "../../_lib";

export const metadata: Metadata = { title: "Choose a new password", ...privateMeta };

export default async function CustomerReset({ params, searchParams }: { params: Promise<{ site: string }>; searchParams: Promise<{ token?: string }> }) {
  const [{ site }, sp] = await Promise.all([params, searchParams]);
  const { ctx, base } = await requireOpenSite(site);
  const token = typeof sp.token === "string" && /^[\w-]{20,100}$/.test(sp.token) ? sp.token : null;
  return (
    <AuthCard title="Choose a new password">
      {token ? (
        <CustomerResetForm token={token} base={base} style={ctx.theme.buttons.style} />
      ) : (
        <p>
          This link is invalid or incomplete.{" "}
          <Link href={`${base}/account/forgot`} className="underline">
            Request a new one
          </Link>
          .
        </p>
      )}
    </AuthCard>
  );
}
