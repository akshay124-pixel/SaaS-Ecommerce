# Start Now

A multi-tenant SaaS for Indian small businesses to run an online store: a no-code website builder
with reusable themes, a merchant dashboard (catalogue, inventory, orders, customers, discounts,
analytics), cash-on-delivery checkout, and a Super Admin console for plans, offline subscription
billing and store moderation.

**Status:** feature-complete for the documented scope, **not production-certified**. See
[docs/PROGRESS.md](docs/PROGRESS.md) for what is verified and
[docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) before deploying anywhere.

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript · MongoDB (replica set, Mongoose 9) ·
Zod 4 · Tailwind CSS 4 · Radix UI · Recharts · Vitest · Playwright. Optional: Redis (shared cache and
rate limits), Cloudinary (media), Resend (email), Vercel API (custom-domain SSL).

## Quick start (development)

```bash
npm install
cp .env.example .env.local          # defaults work for local development
npm run dev:db                      # local single-node MongoDB replica set on :27027 (keep running)
npm run db:indexes                  # create indexes
npm run db:seed -- --confirm        # optional: 3 demo stores; prints the demo login once
npm run admin:create -- --email you@example.com   # optional: Super Admin; prints a password once
npm run dev                         # http://localhost:3000
```

| URL | What |
| --- | --- |
| `/` | Marketing site |
| `/register`, `/login` | Merchant sign-up / sign-in |
| `/merchant` | Merchant dashboard (store picker → `/merchant/<storeId>`) |
| `/merchant/<storeId>/builder` | Full-screen website builder |
| `/store/<slug>` | A storefront (path mode; subdomains and verified custom domains also route here) |
| `/admin` | Super Admin console (404 for everyone else) |
| `/dev/mailbox` | Emails captured locally when no `RESEND_API_KEY` is set (404 in production) |

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` / `lint` | `tsc --noEmit` / ESLint |
| `npm test` | Vitest unit + integration tests (starts its own in-memory MongoDB) |
| `npm run test:e2e` | Playwright (see [docs/TESTING.md](docs/TESTING.md)) |
| `npm run db:indexes` | Sync MongoDB indexes |
| `npm run db:seed` | Development-only demo data (`--reset-password` issues a new demo password) |
| `npm run admin:create` | Create or promote a Super Admin |

## Documentation

- [Architecture](docs/ARCHITECTURE.md) · [Tenant isolation](docs/TENANT_ISOLATION.md) · [Security](docs/SECURITY.md)
- [Product requirements](docs/PRODUCT_REQUIREMENTS.md) · [Implementation plan](docs/IMPLEMENTATION_PLAN.md)
- [Testing](docs/TESTING.md) · [Known limitations](docs/KNOWN_LIMITATIONS.md) · [Progress](docs/PROGRESS.md)
