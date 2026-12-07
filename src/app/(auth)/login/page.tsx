import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/forms";
import { Alert } from "@/components/ui/alert";
import { getCurrentUser } from "@/server/auth/session";
import { safeRedirectPath } from "@/lib/security/url";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string }> }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(safeRedirectPath(sp.next, user.isSuperAdmin ? "/admin" : "/merchant"));
  return (
    <>
      <h1 className="font-display text-2xl font-bold tracking-tight text-fg">Welcome back</h1>
      <p className="mt-1.5 mb-8 text-sm text-fg-muted">Sign in to manage your store.</p>
      {sp.reset ? <Alert tone="success" className="mb-4">Your password was changed. Sign in with your new password.</Alert> : null}
      <LoginForm next={sp.next ?? null} />
      <p className="mt-8 text-center text-sm text-fg-muted">
        New to CommerceOS?{" "}
        <Link href="/register" className="font-medium text-brand hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
