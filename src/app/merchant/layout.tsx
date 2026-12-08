import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";

export const metadata: Metadata = { title: { default: "Dashboard", template: "%s · Start Now" }, robots: { index: false, follow: false } };

export default async function MerchantRoot({ children }: { children: React.ReactNode }) {
  if (!(await getCurrentUser())) redirect("/login?next=/merchant");
  return children;
}
