import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { AdminShell } from "@/components/admin/shell";

export const metadata: Metadata = { title: { default: "Platform admin", template: "%s · Platform admin" }, robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  // Non-admins get a plain 404 so the console's existence isn't confirmed.
  if (!user.isSuperAdmin) notFound();
  return <AdminShell user={{ name: user.name, email: user.email }}>{children}</AdminShell>;
}
