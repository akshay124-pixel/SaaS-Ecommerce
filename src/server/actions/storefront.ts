"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { runAction, AppError } from "@/lib/errors";
import { decodeSiteKey } from "@/lib/tenancy/hostname";
import { resolveStore, type PublicStore, searchSuggestions } from "@/server/services/storefront.service";
import { createCustomerSession, destroyCustomerSession, getCurrentCustomer, getGuestToken, requestMeta, revokeCustomerSessions } from "@/server/auth/session";
import { addToCart, setCartQty, setCartCoupon, toggleWishlist, mergeGuestCart, getCartView, type CartOwner } from "@/server/services/cart.service";
import { placeOrder } from "@/server/services/checkout.service";
import { registerCustomer, loginCustomer, requestCustomerReset, resetCustomerPassword, updateCustomerProfile, changeCustomerPassword, saveAddress, deleteAddress, subscribeNewsletter, submitContactMessage } from "@/server/services/customer.service";
import { customerCancelOrder, customerRequestReturn } from "@/server/services/order.service";
import { submitReview } from "@/server/services/review.service";
import { rateLimit } from "@/lib/security/rate-limit";

/**
 * Storefront server actions. The store is ALWAYS resolved from the `x-cos-site` header that
 * proxy.ts sets (and overwrites) — never from a client-supplied store id. Customer identity
 * comes from the per-store httpOnly session cookie.
 */
async function currentStore(): Promise<PublicStore> {
  const raw = (await headers()).get("x-cos-site");
  const key = raw ? decodeSiteKey(raw) : null;
  const store = key ? await resolveStore(key) : null;
  if (!store) throw new AppError("NOT_FOUND", "Store not found");
  return store;
}

async function openStore(): Promise<PublicStore> {
  const store = await currentStore();
  if (!store.open) throw new AppError("STORE_UNAVAILABLE", "This store is not taking orders right now");
  return store;
}

async function owner(store: PublicStore, createGuest: boolean): Promise<CartOwner> {
  const customer = await getCurrentCustomer(store.id);
  return { storeId: store.id, customerId: customer?.id ?? null, guestToken: await getGuestToken(store.id, createGuest) };
}

async function requireCustomer(store: PublicStore) {
  const c = await getCurrentCustomer(store.id);
  if (!c) throw new AppError("UNAUTHENTICATED", "Please sign in to continue");
  return c;
}

const id = z.string().regex(/^[a-f0-9]{24}$/, "Invalid item");
const qty = z.number().int().min(0).max(99);

/* ───────────── Cart & wishlist ───────────── */

export async function addToCartAction(variantId: string, quantity: number) {
  return runAction(async () => {
    const store = await openStore();
    const { ip } = await requestMeta();
    await rateLimit(`cart:${store.id}:${ip}`, 120, 60);
    const o = await owner(store, true);
    await addToCart(o, id.parse(variantId), qty.min(1).parse(quantity));
    const view = await getCartView(o);
    return { count: view.lines.reduce((a, l) => a + l.qty, 0) };
  });
}

export async function setCartQtyAction(variantId: string, quantity: number) {
  return runAction(async () => {
    const store = await currentStore();
    const o = await owner(store, true);
    await setCartQty(o, id.parse(variantId), qty.parse(quantity));
  });
}

export async function applyCouponAction(code: string | null) {
  return runAction(async () => {
    const store = await openStore();
    const { ip } = await requestMeta();
    await rateLimit(`coupon:${store.id}:${ip}`, 20, 300);
    const o = await owner(store, true);
    const clean = code === null ? null : z.string().trim().toUpperCase().min(2).max(30).parse(code);
    await setCartCoupon(o, clean);
    if (clean) {
      const view = await getCartView(o);
      if (view.pricing.coupon?.error) {
        await setCartCoupon(o, null);
        throw new AppError("VALIDATION", view.pricing.coupon.error);
      }
    }
  });
}

/** Re-prices the cart for an address (shipping, serviceability, COD) on the checkout page. */
export async function quoteAction(address: { state: string; pincode: string } | null) {
  return runAction(async () => {
    const store = await currentStore();
    const o = await owner(store, false);
    const a = address ? z.object({ state: z.string().max(60), pincode: z.string().regex(/^\d{6}$/) }).safeParse(address) : null;
    const view = await getCartView(o, { address: a?.success ? a.data : null });
    return { pricing: view.pricing, hasIssues: view.hasIssues };
  });
}

export async function toggleWishlistAction(productId: string) {
  return runAction(async () => {
    const store = await currentStore();
    const o = await owner(store, true);
    return { saved: await toggleWishlist(o, id.parse(productId)) };
  });
}

/* ───────────── Checkout ───────────── */

export async function placeOrderAction(input: unknown) {
  return runAction(async () => {
    const store = await openStore();
    const { ip } = await requestMeta();
    const o = await owner(store, false);
    if (!o.customerId && !o.guestToken) throw new AppError("BAD_REQUEST", "Your cart is empty");
    return placeOrder(o, input, ip);
  });
}

/* ───────────── Customer accounts ───────────── */

export async function customerRegisterAction(input: unknown) {
  return runAction(async () => {
    const store = await currentStore();
    const { ip } = await requestMeta();
    const res = await registerCustomer(store, input, ip);
    if ("customerId" in res) {
      await createCustomerSession(store.id, res.customerId);
      await mergeGuestCart(store.id, await getGuestToken(store.id, false), res.customerId);
      return { signedIn: true };
    }
    return { signedIn: false };
  });
}

export async function customerLoginAction(input: unknown) {
  return runAction(async () => {
    const store = await currentStore();
    const { ip } = await requestMeta();
    const customerId = await loginCustomer(store, input, ip);
    await createCustomerSession(store.id, customerId);
    await mergeGuestCart(store.id, await getGuestToken(store.id, false), customerId);
  });
}

export async function customerLogoutAction() {
  return runAction(async () => {
    const store = await currentStore();
    await destroyCustomerSession(store.id);
  });
}

export async function customerForgotAction(input: unknown) {
  return runAction(async () => {
    const store = await currentStore();
    const { ip } = await requestMeta();
    await requestCustomerReset(store, input, ip);
  });
}

export async function customerResetAction(input: unknown) {
  return runAction(async () => {
    const store = await currentStore();
    await resetCustomerPassword(store, input);
  });
}

export async function updateProfileAction(input: unknown) {
  return runAction(async () => {
    const store = await currentStore();
    const c = await requireCustomer(store);
    await updateCustomerProfile(store.id, c.id, input);
  });
}

export async function changeCustomerPasswordAction(current: string, next: string) {
  return runAction(async () => {
    const store = await currentStore();
    const c = await requireCustomer(store);
    await changeCustomerPassword(store.id, c.id, String(current), String(next));
    await revokeCustomerSessions(store.id, c.id, true);
  });
}

export async function saveAddressAction(addressId: string | null, input: unknown) {
  return runAction(async () => {
    const store = await currentStore();
    const c = await requireCustomer(store);
    await saveAddress(store.id, c.id, addressId, input);
  });
}

export async function deleteAddressAction(addressId: string) {
  return runAction(async () => {
    const store = await currentStore();
    const c = await requireCustomer(store);
    await deleteAddress(store.id, c.id, String(addressId));
  });
}

/* ───────────── Orders (customer self-service) ───────────── */

export async function cancelOrderAction(orderId: string, accessToken: string | null, reason: string) {
  return runAction(async () => {
    const store = await currentStore();
    const c = await getCurrentCustomer(store.id);
    await customerCancelOrder(store.id, c?.id ?? null, id.parse(orderId), accessToken, String(reason).slice(0, 300));
  });
}

export async function requestReturnAction(orderId: string, accessToken: string | null, reason: string) {
  return runAction(async () => {
    const store = await currentStore();
    const c = await getCurrentCustomer(store.id);
    await customerRequestReturn(store.id, c?.id ?? null, id.parse(orderId), accessToken, String(reason).slice(0, 500));
  });
}

export async function submitReviewAction(input: unknown) {
  return runAction(async () => {
    const store = await currentStore();
    const c = await requireCustomer(store);
    const { ip } = await requestMeta();
    await rateLimit(`review:${store.id}:${ip}`, 10, 3600);
    await submitReview(store.id, c.id, input);
  });
}

/* ───────────── Engagement ───────────── */

export async function newsletterAction(email: string) {
  return runAction(async () => {
    const store = await currentStore();
    const { ip } = await requestMeta();
    await subscribeNewsletter(store, String(email), ip);
  });
}

export async function contactAction(input: Record<string, unknown>) {
  return runAction(async () => {
    const store = await currentStore();
    const { ip } = await requestMeta();
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    // Honeypot filled → silently accept without storing (bots get no signal).
    if (str(input?.website)) return;
    await submitContactMessage(store, { name: str(input?.name), email: str(input?.email), phone: str(input?.phone), message: str(input?.message) }, ip);
  });
}

export async function suggestAction(q: string) {
  return runAction(async () => {
    const store = await currentStore();
    const { ip } = await requestMeta();
    await rateLimit(`suggest:${store.id}:${ip}`, 120, 60);
    return searchSuggestions(store.id, String(q).slice(0, 80));
  });
}
