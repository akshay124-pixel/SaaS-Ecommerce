# Tenant isolation

Every store is a tenant. Merchant, staff, customer, catalogue, order, media, site and billing data
belong to exactly one store. Isolation is enforced in several independent layers so that one
mistake does not become a cross-tenant leak.

## Layers

1. **Routing.** Storefront hosts and paths resolve to exactly one store (`src/proxy.ts` →
   `/sf/<siteKey>`). Custom domains resolve only via a `VERIFIED` `DomainMapping` (TXT ownership
   check). The internal `/sf/*` path is not directly reachable.
2. **Access derivation.** The store id in a URL or action argument is only a *selector*.
   `requireStoreAccess(storeId, permission)` reloads the caller's active membership from the
   session; non-members get `NOT_FOUND` (existence is not revealed), members lacking the
   permission get `FORBIDDEN`. Super Admin pages return 404 to non-admins.
3. **Service scoping.** Services take a `MerchantCtx` and include `storeId: ctx.storeOid` in every
   filter and every update. Ids from the client are always combined with the store id
   (`{ _id, storeId }`), never looked up alone.
4. **Tenant guard plugin** (`src/lib/db/tenant-plugin.ts`). Every tenant model registers it. Any
   find / update / delete / count / aggregate without a `storeId` constraint **throws** before
   reaching MongoDB. Cross-tenant queries must opt in explicitly with `.setOptions(CROSS)` and are
   used only by platform-admin reporting and background jobs (cron sweeps, notification queue).
5. **Cross-reference checks.** References inside a store's records (category in a product, product
   in a collection, image in site content, variant in a cart) are verified to belong to the same
   store. Site content may only embed this store's media (`assertImagesOwned`).
6. **Customer identity.** Customer accounts and sessions are per store (`cos_c_<storeId>`); a
   customer of store A has no session in store B. Guest order pages require a signed access token.
7. **Cache namespacing.** Cache keys are `…:t:<storeId>:…`; `invalidateTenant` clears only that
   store.
8. **Previews.** Draft-preview tokens are HMAC-signed over `storeId.expiry` and checked against the
   store being rendered; the preview cookie is per store.

## Verification

`tests/integration/tenancy.test.ts` (runs against an in-memory MongoDB replica set) creates two stores
and asserts that store A cannot read, edit, delete, export, restore, embed or reference store B's
products, inventory, customers, orders, site versions, media, domains, carts, customer orders,
preview tokens or cache entries, and that the guard plugin throws on unscoped queries. E2E:
`tests/e2e/merchant.spec.ts` checks a signed-in merchant gets 404 on another merchant's store;
`tests/e2e/admin.spec.ts` checks merchants get 404 on `/admin`; `tests/e2e/builder.spec.ts` checks
a visitor never sees draft content and a forged preview token is rejected.

## Rules for new code

- Tenant model? Add `storeId` (indexed) and register the plugin (`defineModel(..., { tenant: true })`).
- Never query a tenant model by `_id` alone.
- Use `CROSS` only in platform-admin services or jobs, and never with input a merchant controls.
- Add a case to `tenancy.test.ts` for every new tenant resource.
