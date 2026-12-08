# Known limitations

Honest list as of 2026-12-08. Items marked **(launch blocker)** must be resolved or consciously
accepted before real merchants use the platform.

## Payments and billing
- **Cash on delivery is the only customer payment method.** No online gateway (UPI/cards) is integrated.
- **Subscriptions are billed offline.** A Super Admin records bank/UPI/cash payments by reference.
  There is no automated charging, no GST invoice for the subscription itself, and no dunning beyond
  the PAST_DUE grace period and owner emails.

## Infrastructure
- **(launch blocker)** Without `REDIS_URL`, caching and rate limits are per process. Multi-instance
  or serverless deployments must configure Redis.
- **(launch blocker)** Without Cloudinary, media is stored on local disk, which is not persistent on
  serverless hosts (production refuses this unless `ALLOW_LOCAL_MEDIA_IN_PRODUCTION=true`).
- Email delivery supports Resend only. Without `RESEND_API_KEY` nothing is sent; messages are
  captured for `/dev/mailbox`.
- Custom-domain SSL registration is automated only for Vercel (`VERCEL_*`). Elsewhere, the domain
  must be added to the host manually after DNS verification.
- Cron routes must be scheduled by the host (`vercel.json` covers Vercel) and need `CRON_SECRET`.
- The app has not been deployed to a production environment by this project; only local
  `next build` has been verified.

## Product
- Invoices number as `<prefix>-<order number>`. Order numbers are sequential per store but cancelled
  orders keep their number, and there is no per-financial-year series or credit notes. Check with an
  accountant before relying on them for GST filing. CGST/SGST vs IGST is split by comparing the
  seller's and the delivery address's state; per-line tax is shown as a rate, not an amount.
- Shipping carriers are not integrated: courier name, tracking number and link are entered manually.
- No SMS/WhatsApp notifications; email and in-dashboard inbox only.
- Builder: the preview refreshes after each autosave (~1.2s), not on every keystroke; sections are
  reordered in the side list (drag or arrows), not on the canvas; clicking in the preview doesn't
  select a section. Undo history is per browser tab and resets on reload (checkpoints persist).
- Policy pages (shipping, returns, privacy, terms) start empty; merchants must write them. No legal
  text is generated.
- Single currency (INR) and English only.
- The merchant-facing audit trail is not exposed; audit logs are visible to Super Admins.
- No two-factor authentication; no admin impersonation (by design).
- Store archive hides the store from the merchant's store list; restoring needs the direct
  settings URL or support.

## Verification gaps
- No load or penetration testing has been performed.
- Accessibility has been checked by hand (labels, focus, keyboard reorder), not with an automated
  audit or assistive-technology testing.
- `/dev/mailbox` returning 404 in production is enforced in code but was not exercised against a
  running production server.
- `orders.spec.ts` and `admin.spec.ts` run only when credentials are supplied (see TESTING.md).
