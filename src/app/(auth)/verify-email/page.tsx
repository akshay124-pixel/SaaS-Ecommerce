import Link from "next/link";
import type { Metadata } from "next";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { verifyEmail } from "@/server/services/auth.service";
import { getCurrentUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Verify email" };

/** Verification happens on GET of a single-use token; the token is consumed atomically. */
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  let ok = false;
  const message = "This verification link is invalid or has expired.";
  if (token && token.length >= 20 && token.length <= 100) {
    ok = await verifyEmail(token).then(
      () => true,
      () => false,
    );
  }
  const user = await getCurrentUser();
  return (
    <>
      <h1 className="font-display text-2xl font-bold tracking-tight text-fg">Email verification</h1>
      <div className="mt-6">
        {ok ? <Alert tone="success" title="Email verified">Thanks, your email address is confirmed.</Alert> : <Alert tone="danger" title="We couldn't verify your email">{message} You can request a new link from your dashboard.</Alert>}
      </div>
      <Button asChild className="mt-6 w-full">
        <Link href={user ? "/merchant" : "/login"}>{user ? "Go to dashboard" : "Sign in"}</Link>
      </Button>
    </>
  );
}
