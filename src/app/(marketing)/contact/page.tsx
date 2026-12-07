import type { Metadata } from "next";
import { Mail, Phone } from "lucide-react";
import { getPlatformSettings } from "@/server/services/auth.service";

export const metadata: Metadata = { title: "Contact" };

export default async function ContactPage() {
  const s = await getPlatformSettings();
  return (
    <div className="container-app max-w-3xl py-16 md:py-24">
      <h1 className="font-display text-4xl font-bold tracking-tight text-fg">Contact us</h1>
      <p className="mt-4 text-lg text-fg-muted">Questions about CommerceOS, plans or getting started? Reach the team directly. Existing merchants can also open a support ticket from their dashboard.</p>
      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {s.supportEmail ? (
          <a href={`mailto:${s.supportEmail}`} className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-5 hover:shadow-pop">
            <Mail className="size-5 text-brand" aria-hidden />
            <span>
              <span className="block text-sm text-fg-muted">Email</span>
              <span className="font-medium text-fg">{s.supportEmail}</span>
            </span>
          </a>
        ) : null}
        {s.supportPhone ? (
          <a href={`tel:${s.supportPhone}`} className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-5 hover:shadow-pop">
            <Phone className="size-5 text-brand" aria-hidden />
            <span>
              <span className="block text-sm text-fg-muted">Phone</span>
              <span className="font-medium text-fg">{s.supportPhone}</span>
            </span>
          </a>
        ) : null}
        {!s.supportEmail && !s.supportPhone ? <p className="text-sm text-fg-muted">Contact details have not been configured yet. Platform administrators can add them under Admin → Settings.</p> : null}
      </div>
    </div>
  );
}
