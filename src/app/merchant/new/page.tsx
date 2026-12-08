import type { Metadata } from "next";
import { requireUser } from "@/server/context";
import { Logo } from "@/components/platform/logo";
import { CreateStoreForm } from "@/components/merchant/create-store-form";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Create your store" };

export default async function NewStorePage() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <Logo href="/merchant" />
      <h1 className="mt-10 font-display text-2xl font-semibold tracking-tight">Create your store</h1>
      <p className="mt-1 mb-8 text-sm text-fg-muted">Tell us the basics. You can change everything later.</p>
      {!user.emailVerified ? (
        <Alert tone="info" className="mb-6">
          We sent a verification link to {user.email}. You can set up your store now and verify later.
        </Alert>
      ) : null}
      <CreateStoreForm defaultEmail={user.email} />
    </div>
  );
}
