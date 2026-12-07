import "server-only";
import { Types } from "mongoose";
import { env } from "@/lib/env";
import { Notification, InboxItem } from "@/models";
import { isMongoDuplicate } from "@/lib/errors";

/**
 * Durable notification outbox.
 *
 * Messages are first written as QUEUED records, then delivered. Delivery is attempted inline
 * (best-effort) and retried by the cron job (/api/cron/notifications) with backoff, so work
 * never depends on a serverless function surviving after the response.
 *
 * Without RESEND_API_KEY (development), messages are marked DEV_CAPTURED and visible at
 * /dev/mailbox. They are never reported as "sent".
 */
type Branding = { name: string; color?: string; supportEmail?: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function renderEmail(brand: Branding, title: string, paragraphs: string[], cta?: { label: string; url: string }) {
  const color = brand.color && /^#[0-9a-f]{6}$/i.test(brand.color) ? brand.color : "#4F46E5";
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.6;color:#334155">${esc(p)}</p>`).join("");
  const button = cta
    ? `<p style="margin:24px 0"><a href="${esc(cta.url)}" style="background:${color};color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">${esc(cta.label)}</a></p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif"><div style="max-width:560px;margin:0 auto;padding:32px 16px"><div style="background:#fff;border-radius:12px;padding:32px;border:1px solid #e2e8f0"><div style="font-weight:700;font-size:18px;color:#0f172a;margin-bottom:20px">${esc(brand.name)}</div><h1 style="font-size:20px;margin:0 0 16px;color:#0f172a">${esc(title)}</h1>${body}${button}</div><p style="text-align:center;color:#94a3b8;font-size:12px;margin-top:16px">${brand.supportEmail ? `Questions? ${esc(brand.supportEmail)}` : ""}</p></div></body></html>`;
  const text = [title, ...paragraphs, cta ? `${cta.label}: ${cta.url}` : ""].join("\n\n");
  return { html, text };
}

export type EnqueueInput = {
  storeId?: string | null;
  event: string;
  to: string;
  subject: string;
  brand: Branding;
  title: string;
  paragraphs: string[];
  cta?: { label: string; url: string };
  dedupeKey?: string;
};

export async function enqueueEmail(input: EnqueueInput) {
  const { html, text } = renderEmail(input.brand, input.title, input.paragraphs, input.cta);
  try {
    const doc = await Notification.create({
      storeId: input.storeId ? new Types.ObjectId(input.storeId) : null,
      scope: input.storeId ? "STORE" : "PLATFORM",
      event: input.event,
      to: input.to,
      subject: input.subject.slice(0, 200),
      html,
      text,
      dedupeKey: input.dedupeKey ?? null,
    });
    // Best-effort immediate delivery; failures stay QUEUED for the retry job.
    await deliver(String(doc._id)).catch((e) => console.error("[notify] inline delivery failed", e));
    return String(doc._id);
  } catch (err) {
    if (isMongoDuplicate(err)) return null; // already queued (idempotent)
    throw err;
  }
}

const BACKOFF_MIN = [1, 5, 30, 120, 720];

export async function deliver(id: string) {
  const n = await Notification.findOneAndUpdate(
    { _id: id, status: "QUEUED", nextAttemptAt: { $lte: new Date() } },
    { $inc: { attempts: 1 }, $set: { nextAttemptAt: new Date(Date.now() + 5 * 60_000) } }, // lease
    { returnDocument: "after" },
  );
  if (!n) return;
  if (!env.RESEND_API_KEY) {
    await Notification.updateOne({ _id: n._id }, { $set: { status: "DEV_CAPTURED", lastError: null } });
    if (!env.isProd) console.info(`[notify:dev] ${n.event} → ${n.to}: ${n.subject}`);
    return;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: [n.to], subject: n.subject, html: n.html, text: n.text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Email provider responded ${res.status}`);
    const data = (await res.json().catch(() => ({}))) as { id?: string };
    await Notification.updateOne({ _id: n._id }, { $set: { status: "SENT", sentAt: new Date(), providerId: data.id ?? null, lastError: null } });
  } catch (err) {
    const attempts = n.attempts;
    const failed = attempts >= BACKOFF_MIN.length;
    await Notification.updateOne(
      { _id: n._id },
      { $set: { status: failed ? "FAILED" : "QUEUED", lastError: String((err as Error).message).slice(0, 500), nextAttemptAt: new Date(Date.now() + (BACKOFF_MIN[attempts - 1] ?? 720) * 60_000) } },
    );
  }
}

/** Cron: retries due notifications. */
export async function processNotificationQueue(limit = 50) {
  const due = await Notification.find({ status: "QUEUED", nextAttemptAt: { $lte: new Date() } }).select("_id").limit(limit).lean();
  for (const d of due) await deliver(String(d._id));
  return due.length;
}

/** Merchant dashboard in-app notification. */
export async function notifyMerchantInbox(storeId: string, type: string, title: string, body = "", href: string | null = null) {
  await InboxItem.create({ storeId: new Types.ObjectId(storeId), type, title, body, href }).catch((e) => console.error("[inbox]", e));
}
