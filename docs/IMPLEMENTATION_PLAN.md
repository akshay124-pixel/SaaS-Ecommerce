# Implementation plan

Phases as executed. Status is mirrored in [PROGRESS.md](PROGRESS.md).

| # | Phase | Status |
| --- | --- | --- |
| 1 | Foundation: models, tenant guard, services, unit + integration tests | ✅ (commit `097829c`) |
| 2 | Dev DB, admin CLI, index sync, demo seed | ✅ (`48230d1`) |
| 3 | Design system, marketing site, auth, storefront renderer | ✅ (`b7d5df0`) |
| 4 | Storefront: catalogue, product, cart, checkout, orders, account, wishlist, SEO routes | ✅ |
| 5 | Merchant dashboard: home, products, categories, collections, inventory, orders, customers, discounts, reviews, messages, analytics, media, settings, domains, staff, billing, support | ✅ |
| 6 | Onboarding wizard, themes, pages & menus, account page, store visibility | ✅ |
| 7 | Website builder, draft preview, history/rollback, undo/redo, drag reorder | ✅ |
| 8 | Super Admin console | ✅ |
| 9 | Cron routes, dev mailbox, invoices & packing slips | ✅ |
| 10 | Documentation and E2E coverage | ✅ |
| 11 | Production readiness: Redis, Cloudinary, Resend, deployment, monitoring, load and security testing | ⬜ needs infrastructure and accounts the project doesn't have yet |
| 12 | Next features (not started): online payments, carrier integration, SMS/WhatsApp, merchant audit view, 2FA | ⬜ |

Phase 11 is the gate to real merchants. See [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).
