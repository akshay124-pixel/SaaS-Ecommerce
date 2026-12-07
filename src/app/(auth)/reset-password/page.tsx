import Link from "next/link";
import type { Metadata } from "next";
import { ResetForm } from "@/components/auth/forms";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <>
      <h1 className="font-display text-2xl font-bold tracking-tight text-fg">Choose a new password</h1>
      <p className="mt-1.5 mb-8 text-sm text-fg-muted">You&apos;ll be signed out of other devices.</p>
      {token && token.length >= 20 ? (
        <ResetForm token={token} />
      ) : (
        <Alert tone="danger" title="Invalid link">
          This reset link is incomplete. <Link href="/forgot-password" className="underline">Request a new one</Link>.
        </Alert>
      )}
    </>
  );
}
