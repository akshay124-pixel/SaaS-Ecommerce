# Testing

## Prerequisites

- Vitest needs nothing running: `tests/global-setup.ts` starts an in-memory MongoDB replica set
  (mongodb-memory-server) and gives each test file its own database.
- Playwright needs the app's database: `npm run dev:db` (local replica set on 127.0.0.1:27027).

## Static checks

```bash
npm run typecheck              # tsc --noEmit
npm run lint                   # ESLint (incl. React Compiler rules)
npm run build                  # production build; needs network access to Google Fonts (next/font)
```

## Unit and integration (Vitest)

```bash
npm test
```

- `tests/unit/*`: pure logic, including money/pricing, order and store state machines, the builder
  section registry, security helpers (URLs, CSV, slugs, sanitiser) and cron authorization.
- `tests/integration/*`: services against a real (in-memory) MongoDB replica set, one database per file. `tenancy.test.ts` is the cross-tenant isolation suite (see
  [TENANT_ISOLATION.md](TENANT_ISOLATION.md)); `commerce.test.ts` covers checkout, stock and COD;
  `platform.test.ts` covers plans, subscriptions and admin operations.

## End-to-end (Playwright)

```bash
npm run db:seed -- --confirm   # demo stores used by storefront/order specs (once per database)
npm run test:e2e               # starts `npm run dev` unless a server is already on E2E_BASE_URL
```

| Spec | Needs | Covers |
| --- | --- | --- |
| `storefront.spec.ts` | demo seed | guest COD checkout + private order link, customer account checkout, sign-in redirects, coupon rejection |
| `merchant.spec.ts` | none | product with variants; merchant A gets 404 on store B |
| `builder.spec.ts` | none | onboarding, add page, builder autosave → draft preview, undo/redo, keyboard drag reorder, tablet preview, draft hidden from visitors, forged preview token rejected |
| `orders.spec.ts` | demo seed + `E2E_DEMO_EMAIL`, `E2E_DEMO_PASSWORD` | full COD lifecycle placed → delivered → collected, shipment tracking, persistent order note |
| `admin.spec.ts` | `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD` | merchants get 404 on `/admin`; record offline payment → active; suspend (storefront offline) and restore |

Specs that need credentials are **skipped** (not passed) when the variables are missing. Create
them with `npm run admin:create -- --email …` and `npm run db:seed -- --confirm --reset-password`.

Each E2E run registers several new merchants. Registration is rate-limited to 10 per IP per hour;
with the in-memory limiter (no `REDIS_URL`), restarting the dev server resets it.

## Manual QA helpers

`scripts/qa/shoot.mjs <outDir> <width> <paths…>` captures full-page screenshots and logs page/console
errors. Set `QA_STATE` to a Playwright storage-state file to capture signed-in pages. On Git Bash
for Windows, prefix with `MSYS_NO_PATHCONV=1` so `/paths` aren't rewritten.
