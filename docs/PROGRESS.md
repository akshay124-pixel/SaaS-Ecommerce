# Start Now — Implementation Progress

This file is the persistent record of what is actually built and verified. Update it at the end of
every working session. Never mark something done that has not been exercised.

## Note on documentation history

Before 2026-12-08 the repository had **no** `README.md` or `docs/*.md` files. They were not in git
history either, despite being referenced by a resume prompt and by `next.config.ts`
(`docs/SECURITY.md`). The README and the documents in `docs/` were written on 2026-12-08 from the code itself.
Any original product intent that lived only in those missing documents is not recoverable. Where
the code implies a requirement, it is recorded in `docs/PRODUCT_REQUIREMENTS.md`.

## Commit history (as found)

| Commit | Scope |
| --- | --- |
| `097829c` | Foundation: domain model, tenant-isolated services, unit + integration tests |
| `48230d1` | Dev database, super-admin creation, index sync and demo seed scripts |
| `b7d5df0` | Design system, marketing site, auth pages, storefront renderer (28 section types) |
| uncommitted (found) | Storefront catalog/category/collection/search/product pages |

## Status by area

Legend: ✅ built and verified · 🟡 partially built · ⬜ not started

| Area | Status | Verified by |
| --- | --- | --- |
| Domain model + tenant guard plugin | ✅ | integration `tenancy.test.ts` |
| Service layer (all modules) | ✅ | integration tests |
| Auth pages (merchant) + account page | ✅ | E2E (register/login in every merchant spec); visual |
| Marketing site | ✅ | visual; claims re-checked against features 2026-12-08 |
| Storefront (catalogue, product, cart, checkout, orders, account, wishlist, SEO routes) | ✅ | `storefront.spec.ts` |
| Merchant dashboard (all modules) | ✅ | `merchant.spec.ts`, `orders.spec.ts`; visual pass of every page |
| Onboarding wizard + launch checklist (server-enforced on first publish) | ✅ | `builder.spec.ts`, `platform.test.ts` |
| Themes gallery, pages & menus, store visibility | ✅ | `builder.spec.ts` (pages); visual |
| Website builder (autosave, draft preview, undo/redo, drag reorder, history, rollback, share link) | ✅ | `builder.spec.ts`; rollback in `platform.test.ts` |
| Invoices & packing slips (print) | ✅ | visual only |
| Super Admin console | ✅ | `admin.spec.ts`; visual pass of every page |
| Cron routes, dev mailbox | ✅ | `cron-auth.test.ts`; HTTP probe (503 without secret) |
| Documentation | ✅ | reconstructed from code 2026-12-08 |
| Production infrastructure (Redis, Cloudinary, Resend, deploy) | ⬜ | see KNOWN_LIMITATIONS.md |

## Session log

### 2026-12-08
- Baseline: `tsc` clean; `vitest` 90/90 passing; `eslint` 2 errors (set-state-in-effect in
  `components/storefront/client.tsx`).
- Fixed: password changes (merchant and customer) now enforce the password policy; a customer
  password change signs out the customer's other sessions.
- Built the rest of the merchant dashboard: products (variant editor, CSV import, bulk status),
  categories, collections, inventory, orders (list, detail, full lifecycle actions, notes), customers,
  discounts, reviews, messages, analytics (charts, CSV), media library, settings (6 tabs), domains,
  staff, billing (plan requests), support. CSV export route for products/orders/analytics.
- Added: themes gallery; onboarding wizard (store creation used to land on a 404); pages & menus;
  `/merchant/account`; store visibility (take offline / archive).
- Added the full-screen website builder generated from the section registry, with autosave,
  conflict detection, signed draft preview via `/api/preview` (storefront renders the draft with a
  banner and `noindex`), desktop/tablet/mobile, undo/redo, drag-and-drop reorder, checkpoints,
  history, rollback and shareable preview links.
- Added the Super Admin console (`/admin`): overview, stores (payments, trial, plan, suspend/restore),
  merchants, billing queue, plans, themes, support desk, audit log, platform settings. The platform
  announcement and maintenance notice now show on merchant dashboards (they were stored but unused).
- Added `/api/cron/notifications`, `/api/cron/subscriptions` (Bearer `CRON_SECRET`, fail closed),
  `vercel.json` schedules, `/dev/mailbox`, printable invoices and packing slips.
- Fixed: orders date filter used UTC day boundaries (now the store timezone); table header
  alignment; media upload now rejects cross-site requests; branding page crash with sparse theme
  settings; subscription and store-created emails linked to routes that don't exist; deleting a page
  now takes a checkpoint first; first publish now enforces the launch checklist on the server (it
  was UI-only); copy that over-claimed (metadata stripping, support SLA, policy templates).
- Docs: README, ARCHITECTURE, TENANT_ISOLATION, SECURITY, TESTING, PRODUCT_REQUIREMENTS,
  IMPLEMENTATION_PLAN, KNOWN_LIMITATIONS.
- Results at end of session: see "Latest verification" below.

## Latest verification

Run on 2026-12-08 at the end of the session, local machine, dev MongoDB replica set:

| Check | Result |
| --- | --- |
| `tsc --noEmit` | clean |
| `eslint .` | 0 errors, 1 warning (React Compiler skips `create-store-form.tsx` because of react-hook-form `watch()`; informational) |
| `vitest run` | 94 / 94 passed (8 files) |
| `playwright test` | 10 / 10 passed, **with** `E2E_ADMIN_*` and `E2E_DEMO_*` set (without them, 2 specs are skipped) |
| `next build` | succeeded (needs network for Google Fonts; one earlier attempt failed fetching fonts and passed on retry) |

Not done: deployment, load testing, penetration testing, automated accessibility audit.
Nothing from this session has been committed to git.
