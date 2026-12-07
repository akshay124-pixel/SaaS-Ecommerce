import Link from "next/link";
import type { Metadata } from "next";
import { ForgotForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPage() {
  return (
    <>
      <h1 className="font-display text-2xl font-bold tracking-tight text-fg">Reset your password</h1>
      <p className="mt-1.5 mb-8 text-sm text-fg-muted">Enter the email you signed up with and we&apos;ll send you a reset link.</p>
      <ForgotForm />
      <p className="mt-8 text-center text-sm">
        <Link href="/login" className="text-brand hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
