# Product requirements

**Provenance:** the original requirements document was never committed. This version was
reconstructed on 2026-12-08 from the code, the marketing pages (which state what is offered to
merchants), and the resume brief (multi-tenant architecture, strict tenant isolation, no-code
builder, reusable themes, merchant dashboard, Super Admin, publishing, subscriptions,
production-grade security). Treat it as the working spec; confirm with the product owner.

## Users

| Actor | Goal |
| --- | --- |
| Merchant (store owner) | Create and run an online store without code |
| Staff | Work in a store with a limited role |
| Shopper | Browse, buy with cash on delivery, track orders, manage an account per store |
| Super Admin | Operate the platform: plans, billing, moderation, support, themes |

## Functional requirements

**R1 Accounts & stores.** Merchant sign-up with email verification; password reset; multiple stores
per account; store slug (`/store/<slug>`), subdomain and DNS-verified custom domains; staff
invitations with six roles; store lifecycle draft → published ↔ offline → archived, plus admin
suspension.

**R2 Onboarding.** Guided setup (business, brand, theme, shipping & COD, first product, launch) and a
launch checklist that blocks the first publish until required items (product with stock, business
address, shipping/returns/privacy policies) are done.

**R3 Website builder.** Pages composed of configurable sections (26 types); header/footer settings;
menus; page SEO; theme settings (colours, fonts, buttons, layout, cards, grid, product page, motion);
autosaved draft with conflict detection; desktop/tablet/mobile preview of the real draft;
undo/redo; drag-to-reorder; checkpoints; publish with notes; version history; one-click rollback;
shareable 24h private preview links.

**R4 Themes.** Reusable themes defined once and shared by all stores; switching keeps content and
brand colours and checkpoints first; platform can disable, retire or make themes premium.

**R5 Catalogue & inventory.** Products with up to 3 options / 100 variants, per-variant price, MRP,
cost, SKU, stock and low-stock threshold; images with alt text; categories (2 levels); manual and
rule-based collections; inventory adjustments with history; low-stock alerts; CSV import/export;
media library.

**R6 Storefront & checkout.** Theme-rendered catalogue, search, product pages, cart, wishlist,
customer accounts with addresses, guest checkout, coupons, shipping zones/serviceability, COD with
fee and limits, private order-tracking links, cancellations and return requests, reviews, contact
and newsletter forms, sitemap/robots/canonical URLs.

**R7 Orders.** State machine placed → confirmed → packed → shipped → out for delivery → delivered,
with cancellation, failed delivery/RTO, returns and restocking; COD collection recording; refunds;
notes and timeline; invoices and packing slips; CSV export; email notifications.

**R8 Customers, discounts, reviews, messages, analytics.** Customer profiles, notes and blocking;
coupon management; review moderation; contact inbox and subscriber list; analytics with booked /
delivered / collected sales, AOV, repeat customers, top products/categories/locations, store
timezone ranges with comparison, CSV export.

**R9 Subscriptions.** Plans with feature flags and limits; free trial; offline payment recording;
plan change requests; PAST_DUE grace then EXPIRED; an inactive subscription closes the storefront
and pauses changes but never deletes data.

**R10 Super Admin.** Platform overview, stores (detail, suspend/restore, payments, trial extension,
plan change), merchants (suspend/reactivate), billing queue, plans, themes, support tickets with
replies, audit log, platform settings (trial and grace days, registration switch, announcement,
maintenance notice).

## Non-functional requirements

- **N1 Tenant isolation**: see [TENANT_ISOLATION.md](TENANT_ISOLATION.md). No request may read or
  change another store's data; failures surface as 404.
- **N2 Security**: see [SECURITY.md](SECURITY.md).
- **N3 Correctness of money**: integer paise; server-side recomputation; transactional checkout.
- **N4 Honesty**: no fabricated data, reviews, payments or legal text; demo data is labelled.
- **N5 Accessibility**: labelled controls, keyboard operability, visible focus, no colour-only state.
- **N6 Performance**: published storefronts served from cached immutable snapshots.

## Definition of Done (per feature)

Implemented end to end (UI → action → service → model); permission and tenant checks in the
service; Zod validation; audit entry for sensitive changes; `tsc` and ESLint clean; automated test
(unit/integration/E2E as appropriate); visually checked; no copy that claims more than the code does;
documented in PROGRESS.md and, if limited, KNOWN_LIMITATIONS.md.
