import Link from "next/link";
import type { Metadata } from "next";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getInvitation } from "@/server/services/staff.service";
import { getCurrentUser } from "@/server/auth/session";
import { ROLE_LABELS } from "@/config/permissions";
import { connectDb } from "@/lib/db/connect";
import { AcceptInviteButton } from "./accept";

export const metadata: Metadata = { title: "Join a store" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await connectDb();
  const inv = token.length >= 20 && token.length <= 100 ? await getInvitation(token) : null;
  if (!inv) {
    return (
      <>
        <h1 className="font-display text-2xl font-bold text-fg">Invitation unavailable</h1>
        <Alert tone="danger" className="mt-6">This invitation is invalid, was revoked, or has expired. Ask the store owner to send a new one.</Alert>
      </>
    );
  }
  const user = await getCurrentUser();
  const next = encodeURIComponent(`/invite/${token}`);
  return (
    <>
      <h1 className="font-display text-2xl font-bold tracking-tight text-fg">Join {inv.storeName}</h1>
      <p className="mt-2 text-sm text-fg-muted">
        You&apos;ve been invited as <strong className="text-fg">{ROLE_LABELS[inv.role]}</strong>. This invitation was sent to <strong className="text-fg">{inv.email}</strong>.
      </p>
      <div className="mt-8 space-y-3">
        {user ? (
          user.email === inv.email ? (
            <AcceptInviteButton token={token} />
          ) : (
            <Alert tone="warning">You are signed in as {user.email}. Sign out and sign in as {inv.email} to accept.</Alert>
          )
        ) : (
          <>
            <Button asChild className="w-full" size="lg">
              <Link href={`/login?next=${next}`}>Sign in to accept</Link>
            </Button>
            <Button asChild className="w-full" size="lg" variant="outline">
              <Link href={`/register?next=${next}`}>Create an account with {inv.email}</Link>
            </Button>
          </>
        )}
      </div>
    </>
  );
}
