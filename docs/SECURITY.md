# Security

What the code does today, and the trade-offs it accepts. This is not an external audit; no
penetration test has been performed.

## Authentication and sessions

- Passwords: scrypt (N=32768, r=8, p=1, 16-byte salt, 64-byte key, NFKC-normalised). Policy: 8+
  characters with at least one letter and one number (`src/features/auth/schemas.ts`).
- Sessions are opaque 256-bit random tokens in httpOnly, SameSite=Lax cookies (Secure when
  `APP_URL` is https). Only the SHA-256 of the token is stored. Platform users: `cos_session`;
  storefront customers: `cos_c_<storeId>` (per store).
- Password change and reset revoke the user's other sessions. Suspending a merchant or customer
  revokes all their sessions and blocks sign-in.
- Email verification, password reset, staff invitations and guest order links use single-purpose
  random or HMAC-signed tokens with expiry.
- Super Admins are created only through the CLI (`npm run admin:create`); the admin UI cannot
  promote or suspend admins.

## Authorization

See [TENANT_ISOLATION.md](TENANT_ISOLATION.md). Summary: every merchant request re-derives store
membership and role from the session; services re-check permissions; the tenant guard plugin
rejects unscoped queries; unknown or foreign resources return 404.

## Input and output

- All action and API input is parsed with Zod. Ids are validated as ObjectIds before use.
- Rich text is sanitised server-side with an allow-list (`p, br, strong, b, em, i, u, s, a, ul, ol,
  li, h2–h4, blockquote, hr`; links limited to http(s), mailto, tel). The editor applies the same
  limits client-side, but the server is authoritative.
- Merchant-entered links must be `https://`, `/path`, `mailto:` or `tel:` (`isSafeHref`).
  Colours are validated hex; theme CSS values come from enums, never raw CSS.
- Images in site content must be the store's own media or an approved host (Cloudinary, Unsplash
  for demo content). Uploads are type-checked from magic bytes, size-limited, quota-reserved, and
  rejected unless the request is same-origin.
- Regex search input is escaped. Prototype-polluting keys are skipped when merging settings.
- CSV exports are prefixed with a BOM, sent `no-store`, and cells that start with `= + - @` are
  neutralised against spreadsheet formula injection.
- Emails escape all interpolated values. The dev mailbox renders captured HTML in a sandboxed
  iframe without scripts.

## Abuse controls

Rate limits (fixed window, per IP and/or per account; Redis-backed when `REDIS_URL` is set):
sign-in, registration, password reset, verification resend, customer auth, cart, checkout,
coupon attempts, contact/newsletter/review forms, search suggestions, uploads, exports, CSV
import, store creation and domain verification. Values are in the code at each `rateLimit(...)`
call.

**Without Redis the limiter is per process.** With several instances an attacker gets N× the
limit. Production deployments must set `REDIS_URL`.

## Headers (`next.config.ts`)

CSP (`default-src 'self'`; images from self/Cloudinary/Unsplash; frames from YouTube-nocookie and
Vimeo; `frame-ancestors 'self'`; `object-src 'none'`; `form-action 'self'`), `X-Content-Type-Options:
nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`,
`Permissions-Policy`, and HSTS outside development.

**Trade-off:** `script-src` includes `'unsafe-inline'`. Next.js hydration emits inline scripts;
removing `'unsafe-inline'` requires a per-request nonce, which forces every route (including cached
storefront pages) to render dynamically. We accept inline scripts and rely on output encoding plus
server-side sanitisation to prevent injection. Revisit if storefront caching is redesigned.

## Draft preview

Preview tokens are HMAC-SHA256 over `storeId.expiry` with `SESSION_SECRET` (24h), compared in
constant time. `/api/preview` sets a per-store httpOnly cookie on the platform host only, so custom
domains never receive it. Preview responses are `noindex`. Anyone holding a valid preview link can
view that store's unpublished draft until it expires; treat shared links accordingly.

## Cron

`/api/cron/*` require `Authorization: Bearer $CRON_SECRET` (constant-time compare) and return 503 if
the secret is unset or shorter than 16 characters (fail closed).

## Secrets

Never commit `.env.local`. Required in production: `APP_URL`, `PLATFORM_DOMAIN`, `MONGODB_URI`,
`SESSION_SECRET` (32+ random characters; rotating it signs everyone out and invalidates preview
links). Demo data (`npm run db:seed`) is development-only.

## Reporting

There is no security contact configured yet. Add one (and a `security.txt`) before launch.
