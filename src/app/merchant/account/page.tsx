import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/server/context";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DescriptionList } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { AccountPasswordForm, ResendVerification } from "@/components/merchant/account-forms";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <main id="main" className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <Link href="/merchant" className="inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg">
        <ArrowLeft className="size-4" /> Back to dashboard
      </Link>
      <h1 className="font-display text-2xl font-semibold tracking-tight">Your account</h1>
      <Card>
        <CardHeader title="Profile" />
        <CardBody>
          <DescriptionList
            items={[
              { label: "Name", value: user.name },
              {
                label: "Email",
                value: (
                  <span className="flex flex-wrap items-center gap-2">
                    {user.email} {user.emailVerified ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Not verified</Badge>}
                  </span>
                ),
              },
            ]}
          />
          {!user.emailVerified ? (
            <div className="mt-4">
              <ResendVerification />
            </div>
          ) : null}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Change password" description="You'll stay signed in here; other devices are signed out." />
        <CardBody>
          <AccountPasswordForm />
        </CardBody>
      </Card>
    </main>
  );
}
