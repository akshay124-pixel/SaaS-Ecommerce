import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { env } from "@/lib/env";
import { connectDb } from "@/lib/db/connect";
import { Notification } from "@/models";

export const metadata: Metadata = { title: "Dev mailbox", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Development only: emails captured instead of sent (no RESEND_API_KEY). Returns 404 in
 * production builds, so captured links (verification, password reset) are never exposed there.
 */
export default async function DevMailbox({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  if (env.isProd) notFound();
  const sp = await searchParams;
  await connectDb();
  const items = await Notification.find({ status: "DEV_CAPTURED" }).sort({ createdAt: -1 }).limit(50).select("to subject event createdAt").lean();
  const openId = sp.id && /^[a-f0-9]{24}$/.test(sp.id) ? sp.id : items[0] ? String(items[0]._id) : null;
  const open = openId ? await Notification.findById(openId).select("to subject html createdAt").lean() : null;
  return (
    <main id="main" className="mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-[340px_1fr]">
      <div>
        <h1 className="text-xl font-semibold">Dev mailbox</h1>
        <p className="mb-4 text-sm text-fg-muted">Emails captured locally because no email provider is configured. Nothing here was delivered.</p>
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
          {items.map((n) => (
            <li key={String(n._id)}>
              <a href={`/dev/mailbox?id=${String(n._id)}`} aria-current={String(n._id) === openId ? "true" : undefined} className={`block px-3 py-2 text-sm ${String(n._id) === openId ? "bg-brand-soft" : "hover:bg-surface-2"}`}>
                <span className="block truncate font-medium">{n.subject}</span>
                <span className="block truncate text-xs text-fg-muted">
                  {n.to} · {new Date(n.createdAt!).toLocaleString("en-IN")}
                </span>
              </a>
            </li>
          ))}
          {!items.length ? <li className="px-3 py-6 text-center text-sm text-fg-muted">No captured emails.</li> : null}
        </ul>
      </div>
      {open ? (
        <section aria-label="Email" className="space-y-2">
          <p className="text-sm">
            <strong>{open.subject}</strong> <span className="text-fg-muted">to {open.to}</span>
          </p>
          {/* Sandboxed: no scripts, no same-origin access; links open in a new tab. */}
          <iframe title="Email body" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={`<base target="_blank">${open.html}`} className="h-[70vh] w-full rounded-lg border border-border bg-white" />
        </section>
      ) : null}
    </main>
  );
}
