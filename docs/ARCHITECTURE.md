# Architecture

Reconstructed from the code on 2026-12-08. If the code and this document disagree, the code wins:
fix this document.

## One deployment, three audiences

One Next.js app serves the marketing site and merchant dashboard (platform host), every
storefront (path, subdomain or custom domain), and the Super Admin console.

```
Request ─► src/proxy.ts (tenant routing)
            ├─ platform host, /store/<slug>/…   ─► /sf/p.<slug>/…
            ├─ <slug>.<PLATFORM_DOMAIN>/…        ─► /sf/d.<slug>/…
            ├─ verified custom domain /…         ─► /sf/h.<host>/…
            ├─ direct /sf/*                      ─► 404 (internal route only)
            └─ everything else                   ─► marketing, /merchant, /admin, /api
```

`src/app/sf/[site]` decodes the site key, resolves the store (`storefront.service.resolveStore`,
cached), and renders the **published snapshot**. Custom domains resolve only through a
`DomainMapping` with status `VERIFIED`.

## Layers

| Layer | Location | Rule |
| --- | --- | --- |
| Routes / pages | `src/app` | Server components fetch through services; no direct model access except small, store-scoped lookups |
| Server actions | `src/server/actions` | Thin: parse ids, re-derive access from the session, call a service, refresh |
| Services | `src/server/services` | All business rules, permission checks (`assertPermission`), audit logging |
| Models | `src/models` | Mongoose schemas; tenant models carry `storeId` and the tenant guard plugin |
| Pure domain logic | `src/features` | State machines, pricing, section registry, themes: no I/O, unit-tested |
| Infrastructure | `src/lib` | DB connection, cache/rate limit, env, money, security helpers, media drivers |

### Access context

- `requireUser()`: signed-in platform user (merchant or admin).
- `requireStoreAccess(storeId, permission)` → `MerchantCtx { storeId, storeOid, userId, role, permissions }`.
  Non-members get **NOT_FOUND**; members without the permission get **FORBIDDEN**.
- `requireSuperAdmin()` → `PlatformAdminCtx`. The `/admin` layout and pages return 404 to non-admins.
- Merchant actions go through `merchant(storeId, perm, fn)` / `merchantRead(...)` in
  `src/server/actions/merchant/_run.ts`. Admin actions go through `admin(fn)` in `src/server/actions/admin.ts`.

Roles (`src/config/permissions.ts`): `STORE_OWNER`, `STORE_ADMIN`, `STORE_MANAGER`,
`ORDER_MANAGER`, `PRODUCT_MANAGER`, `ANALYST`.

## Sessions

- Platform users: opaque random token in cookie `cos_session`; only its SHA-256 is stored.
- Storefront customers: a separate per-store cookie `cos_c_<storeId>`. A customer account belongs to
  exactly one store.
- Guest carts: per-store guest token cookie. Guest order pages need a signed access token (`?t=`).

## Website builder and publishing

- Site content (`themeId`, sparse `themeSettings` overrides, header/footer `globals`, `navigation`,
  `pages[]` of section instances) lives in one `SiteDraft` per store with an optimistic `revision`.
- Sections are configuration only. `src/features/builder/sections.ts` holds 26 section definitions
  (schema, defaults, editor field descriptors, data needs). The builder's inspector is generated from
  those field descriptors; renderers live in `src/components/storefront/sections`.
- **Save:** `saveDraft` validates every section against its schema, checks image ownership and plan
  limits, and writes only if `revision` matches (a mismatch is a `CONFLICT`; the builder stops
  autosaving and asks to reload).
- **Publish** copies the validated draft into an immutable `PublishedVersion` and points
  `Store.activeVersionId` at it. Storefronts render only published versions.
- **Rollback** publishes a new version whose content is a copy of an earlier one (history stays linear). **Checkpoints** (`SiteRevision`, latest 30) are taken
  automatically before theme switches and page deletions, or manually; restoring copies into the draft.
- **Preview:** `createPreviewToken` signs `storeId.expiry` (HMAC, 24h). `/api/preview` verifies it and
  sets a per-store httpOnly cookie on the platform host; the storefront then renders the draft with a
  preview banner, `noindex`, and uncached section data. Visitors without the cookie always see the
  published version. Suspended and archived stores are never previewable.

## Themes

Three themes in code (`src/features/themes/registry.ts`: Atelier, Minimal, Market). Each supplies
default `ThemeSettings`, header/footer defaults, a home template and a swatch. Merchant settings are
stored as **sparse overrides** and merged with `resolveThemeSettings(defaults, overrides)`, so theme
updates still reach stores that didn't change a value. Super Admins can disable a theme, mark it
premium (plan-gated) or retiring.

## Commerce

- Money is integer **paise** everywhere (`src/lib/money`). Percentage coupons are basis points.
- Checkout (`checkout.service`) runs in a MongoDB transaction: price recomputed server-side, stock
  reserved, coupon redemption recorded, idempotency key honoured. Payment method: **cash on delivery**.
- Order and payment state machines: `src/features/orders/state.ts`. COD collection must equal the
  order total; returned goods are restocked once (`inventoryState` DEDUCTED → RESTOCKED).
- Analytics are computed from orders in the store's timezone (`src/features/analytics/time.ts`).

## Subscriptions

Plans (`Plan`) are snapshotted into each `Subscription`. Billing is **offline**: merchants request a
plan change; a Super Admin records the payment (bank/UPI/cash reference, unique per store), which
activates the period. `runSubscriptionSweep` (cron) moves ended trials to EXPIRED and lapsed paid
periods through PAST_DUE (grace) to EXPIRED, emailing the owner. Entitlements
(`entitlement.service`) gate features and reserve quotas atomically; an inactive subscription
closes the storefront and blocks changes, but never deletes data.

## Background work

- Email outbox (`Notification`): written as QUEUED, delivered inline best-effort, retried with
  backoff by `GET /api/cron/notifications`. Without `RESEND_API_KEY` messages are marked
  `DEV_CAPTURED` (never "sent") and shown at `/dev/mailbox` in development.
- `GET /api/cron/subscriptions` runs the subscription sweep.
- Both cron routes require `Authorization: Bearer $CRON_SECRET` and refuse to run if it isn't set.
  `vercel.json` schedules them (Vercel sends the header automatically when `CRON_SECRET` is set).

## Caching

`src/lib/cache`: Redis when `REDIS_URL` is set, otherwise an in-process memory store (single
instance only). Used for site-key resolution, published snapshots, section data and rate limits.
Keys are namespaced per tenant; `invalidateTenant(storeId)` drops a store's entries.
