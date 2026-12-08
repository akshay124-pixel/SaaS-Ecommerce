# Start Now AI Studio architecture

## Repository audit

| Existing boundary | Studio integration |
| --- | --- |
| Next.js App Router and merchant route group | A store-scoped Studio screen shares the existing merchant dashboard and session. The visual editor can open Studio with a selected page and section. |
| Tenant resolution and access | Merchant mutations derive the actor from the session. Tenant records use the existing Mongoose tenant guard. Super Admin controls have a separate authorization boundary. |
| Section registry and theme registry | The provider receives a compact description of supported options. The compiler turns the proposal into ordinary editable site configuration. |
| SiteDraft, SiteRevision and PublishedVersion | The draft revision identifies the input design. Applying a proposal must check the revision and preserve a checkpoint. Publishing remains a separate merchant operation. |
| Product, Category, Collection and MediaAsset | The worker selects catalog and asset context for the authorized store. Assets resolve through the existing media drivers. |
| Subscriptions and plans | Generation access uses the current subscription and plan. Resource reservations and provider usage belong on the server. |
| Storefront and checkout | The storefront already renders site configuration and resolves catalog data. Existing cart, customer accounts and COD routes remain the buying experience. |
| Admin and observability | The console exposes configuration and aggregated job outcomes. Provider keys are server environment values. |
| Verification | Vitest covers pure generation and MongoDB service behavior. Playwright exercises the actual merchant and storefront routes. |

## Responsibilities

Generation owns the planning contract and compiler. The job service owns durable execution, authorization, spending and draft commits. The Studio screen owns discovery, review and job interaction. The integration layer owns provider transport, palette extraction, entry points, admin controls and release verification.
