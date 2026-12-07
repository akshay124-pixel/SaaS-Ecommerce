import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/forms";
import { Alert } from "@/components/ui/alert";
import { getCurrentUser } from "@/server/auth/session";
import { getPlatformSettings } from "@/server/services/auth.service";

export const metadata: Metadata = { title: "Create your account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect("/merchant");
  const settings = await getPlatformSettings();
  return (
    <>
      <h1 className="font-display text-2xl font-bold tracking-tight text-fg">Create your account</h1>
      <p className="mt-1.5 mb-8 text-sm text-fg-muted">Start a {settings.trialDays}-day free trial. No card required.</p>
      {settings.registrationOpen ? <RegisterForm next={next ?? null} /> : <Alert tone="warning" title="Registrations are paused">New sign-ups are temporarily closed. Please check back soon.</Alert>}
      <p className="mt-8 text-center text-sm text-fg-muted">
        Already have an account?{" "}
        <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-medium text-brand hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
