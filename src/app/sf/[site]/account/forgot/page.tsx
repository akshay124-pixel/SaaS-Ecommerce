import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/storefront/account-shell";
import { CustomerForgotForm } from "@/components/storefront/commerce";
import { requireOpenSite, privateMeta } from "../../_lib";

export const metadata: Metadata = { title: "Reset password", ...privateMeta };

export default async function CustomerForgot({ params }: { params: Promise<{ site: string }> }) {
  const { site } = await params;
  const { ctx, base } = await requireOpenSite(site);
  return (
    <AuthCard title="Reset your password" subtitle="We'll email you a link to choose a new password." footer={<Link href={`${base}/account/login`} className="underline">Back to sign in</Link>}>
      <CustomerForgotForm style={ctx.theme.buttons.style} />
    </AuthCard>
  );
}
