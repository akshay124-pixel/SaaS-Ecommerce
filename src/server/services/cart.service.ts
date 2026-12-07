import "server-only";
import { Types, type ClientSession } from "mongoose";
import { AppError } from "@/lib/errors";
import { sha256 } from "@/lib/auth/password";
import { Cart, Product, ProductVariant, Coupon, StoreSettings, Customer, Wishlist } from "@/models";
import { priceCart, type CouponRule, type PricingResult, type ShippingRules, type CodRules } from "@/features/checkout/pricing";

/**
 * Carts are tenant-scoped (storeId is part of every lookup) and identified by either a signed-in
 * customer or a hashed guest token. Prices are NEVER stored in the cart: every view and the
 * final checkout recompute totals from current product data on the server.
 */
export type CartOwner = { storeId: string; customerId: string | null; guestToken: string | null };

const CART_TTL_MS = 30 * 24 * 3600_000;
type CartItem = { productId: Types.ObjectId; variantId: Types.ObjectId; qty: number; addedAt?: Date };

function ownerFilter(o: CartOwner) {
  const storeId = new Types.ObjectId(o.storeId);
  if (o.customerId) return { storeId, customerId: new Types.ObjectId(o.customerId) };
  if (o.guestToken) return { storeId, token: sha256(o.guestToken) };
  return null;
}

async function findCart(o: CartOwner, session?: ClientSession) {
  const f = ownerFilter(o);
  return f ? Cart.findOne(f).session(session ?? null) : null;
}

async function getOrCreateCart(o: CartOwner) {
  const f = ownerFilter(o);
  if (!f) throw new AppError("BAD_REQUEST", "Cart unavailable");
  return Cart.findOneAndUpdate(f, { $setOnInsert: { ...f, items: [] }, $set: { expiresAt: new Date(Date.now() + CART_TTL_MS) } }, { upsert: true, returnDocument: "after" });
}

export async function addToCart(o: CartOwner, variantId: string, qty: number) {
  if (!/^[a-f0-9]{24}$/.test(variantId)) throw new AppError("NOT_FOUND", "Product not found");
  qty = Math.max(1, Math.min(99, Math.floor(qty)));
  const storeId = new Types.ObjectId(o.storeId);
  const v = await ProductVariant.findOne({ _id: new Types.ObjectId(variantId), storeId, active: true }).lean();
  if (!v) throw new AppError("NOT_FOUND", "Product not found");
  const p = await Product.findOne({ _id: v.productId, storeId, status: "ACTIVE" }).select("_id").lean();
  if (!p) throw new AppError("NOT_FOUND", "This product is no longer available");
  const available = v.onHand - v.reserved;
  const cart = await getOrCreateCart(o);
  const existing = (cart.items as CartItem[]).find((i) => String(i.variantId) === variantId);
  const nextQty = Math.min(99, (existing?.qty ?? 0) + qty);
  if (nextQty > available) throw new AppError("OUT_OF_STOCK", available > 0 ? `Only ${available} left in stock` : "This item is out of stock");
  if (existing) existing.qty = nextQty;
  else {
    if (cart.items.length >= 50) throw new AppError("BAD_REQUEST", "Your cart is full");
    cart.items.push({ productId: v.productId, variantId: v._id, qty, addedAt: new Date() });
  }
  await cart.save();
}

export async function setCartQty(o: CartOwner, variantId: string, qty: number) {
  const cart = await findCart(o);
  if (!cart) return;
  qty = Math.max(0, Math.min(99, Math.floor(qty)));
  if (qty === 0) cart.items.pull({ variantId: new Types.ObjectId(variantId) });
  else {
    const item = (cart.items as CartItem[]).find((i) => String(i.variantId) === variantId);
    if (!item) return;
    const v = await ProductVariant.findOne({ _id: item.variantId, storeId: new Types.ObjectId(o.storeId) }).lean();
    const available = v ? v.onHand - v.reserved : 0;
    if (qty > available) throw new AppError("OUT_OF_STOCK", available > 0 ? `Only ${available} left in stock` : "This item is out of stock");
    item.qty = qty;
  }
  await cart.save();
}

export async function setCartCoupon(o: CartOwner, code: string | null) {
  const cart = await getOrCreateCart(o);
  cart.couponCode = code ? code.trim().toUpperCase().slice(0, 40) : null;
  await cart.save();
}

export async function clearCart(o: CartOwner, session?: ClientSession) {
  const f = ownerFilter(o);
  if (f) await Cart.deleteOne(f, { session });
}

/** Moves a guest cart into the customer's cart after sign-in (quantities merged, capped). */
export async function mergeGuestCart(storeId: string, guestToken: string | null, customerId: string) {
  if (!guestToken) return;
  const sid = new Types.ObjectId(storeId);
  const guest = await Cart.findOne({ storeId: sid, token: sha256(guestToken) });
  if (!guest || !guest.items.length) return;
  const cart = await getOrCreateCart({ storeId, customerId, guestToken: null });
  for (const gi of guest.items) {
    const ex = (cart.items as CartItem[]).find((i) => String(i.variantId) === String(gi.variantId));
    if (ex) ex.qty = Math.min(99, (ex.qty ?? 0) + (gi.qty ?? 0));
    else if (cart.items.length < 50) cart.items.push(gi);
  }
  if (!cart.couponCode && guest.couponCode) cart.couponCode = guest.couponCode;
  await cart.save();
  await Cart.deleteOne({ _id: guest._id, storeId: sid });
  // Wishlist merge as well.
  const gw = await Wishlist.findOne({ storeId: sid, token: sha256(guestToken) }).lean();
  if (gw?.productIds?.length) {
    await Wishlist.updateOne({ storeId: sid, customerId: new Types.ObjectId(customerId) }, { $addToSet: { productIds: { $each: gw.productIds } } }, { upsert: true });
    await Wishlist.deleteOne({ _id: gw._id, storeId: sid });
  }
}

/* ───────────── Pricing view ───────────── */

export type CartLine = {
  variantId: string;
  productId: string;
  slug: string;
  name: string;
  variantTitle: string;
  image: string | null;
  unitPrice: number;
  mrp: number;
  qty: number;
  lineTotal: number;
  available: number;
  issue: string | null;
};
export type CartView = { lines: CartLine[]; pricing: PricingResult; couponCode: string | null; hasIssues: boolean };

export async function loadPricingRules(storeId: Types.ObjectId, session?: ClientSession): Promise<{ shipping: ShippingRules; cod: CodRules }> {
  const s = await StoreSettings.findOne({ storeId }).session(session ?? null).lean();
  const sh = s?.shipping;
  return {
    shipping: {
      flatRate: sh?.flatRate ?? 0,
      freeAbove: sh?.freeAbove ?? null,
      serviceability: (sh?.serviceability as ShippingRules["serviceability"]) ?? "ALL_INDIA",
      pincodePrefixes: sh?.pincodePrefixes ?? [],
      states: sh?.states ?? [],
      zones: (sh?.zones ?? []).map((z: { name?: string | null; states: string[]; rate?: number | null; freeAbove?: number | null }) => ({ name: z.name ?? "", states: z.states, rate: z.rate ?? 0, freeAbove: z.freeAbove ?? null })),
    },
    cod: { enabled: s?.cod?.enabled ?? true, minOrder: s?.cod?.minOrder ?? 0, maxOrder: s?.cod?.maxOrder ?? 5_000_000, fee: s?.cod?.fee ?? 0 },
  };
}

export function toCouponRule(c: { code: string; type: string; value: number; minSubtotal?: number | null; maxDiscount?: number | null; startsAt?: Date | null; endsAt?: Date | null; usageLimit?: number | null; usedCount?: number | null; productIds?: unknown[]; collectionIds?: unknown[]; firstOrderOnly?: boolean | null; active?: boolean | null }): CouponRule {
  return {
    code: c.code,
    type: c.type as "PERCENT" | "FIXED",
    value: c.value,
    minSubtotal: c.minSubtotal ?? 0,
    maxDiscount: c.maxDiscount ?? null,
    startsAt: c.startsAt ?? null,
    endsAt: c.endsAt ?? null,
    usageLimit: c.usageLimit ?? null,
    usedCount: c.usedCount ?? 0,
    productIds: (c.productIds ?? []).map(String),
    collectionIds: (c.collectionIds ?? []).map(String),
    firstOrderOnly: Boolean(c.firstOrderOnly),
    active: c.active !== false,
  };
}

/** Builds priced lines for a set of (variantId, qty) using CURRENT catalogue data. */
export async function buildLines(storeId: Types.ObjectId, items: { variantId: unknown; qty?: number | null }[], session?: ClientSession) {
  const variantIds = items.map((i) => i.variantId as Types.ObjectId);
  const variants = await ProductVariant.find({ storeId, _id: { $in: variantIds } }).session(session ?? null).lean();
  const products = await Product.find({ storeId, _id: { $in: variants.map((v) => v.productId) } }).select("name slug images status collectionIds taxRateBp categoryId").session(session ?? null).lean();
  const vById = new Map(variants.map((v) => [String(v._id), v]));
  const pById = new Map(products.map((p) => [String(p._id), p]));
  return items.map((it) => {
    const v = vById.get(String(it.variantId));
    const p = v ? pById.get(String(v.productId)) : undefined;
    const qty = it.qty ?? 1;
    const available = v ? Math.max(0, v.onHand - v.reserved) : 0;
    let issue: string | null = null;
    if (!v || !p || !v.active || p.status !== "ACTIVE") issue = "No longer available";
    else if (available <= 0) issue = "Out of stock";
    else if (qty > available) issue = `Only ${available} left`;
    return {
      v,
      p,
      line: {
        variantId: String(it.variantId),
        productId: v ? String(v.productId) : "",
        slug: p?.slug ?? "",
        name: p?.name ?? "Unavailable item",
        variantTitle: v && v.title !== "Default" ? v.title : "",
        image: v?.image || p?.images?.[0]?.url || null,
        unitPrice: v?.price ?? 0,
        mrp: v?.mrp ?? 0,
        qty,
        lineTotal: (v?.price ?? 0) * qty,
        available,
        issue,
      } satisfies CartLine,
    };
  });
}

export async function getCartView(o: CartOwner, opts: { address?: { state: string; pincode: string } | null; isFirstOrder?: boolean } = {}): Promise<CartView> {
  const storeId = new Types.ObjectId(o.storeId);
  const cart = await findCart(o);
  const items = cart?.items ?? [];
  const built = await buildLines(storeId, items);
  const valid = built.filter((b) => !b.line.issue);
  const rules = await loadPricingRules(storeId);
  let coupon: CouponRule | null = null;
  if (cart?.couponCode) {
    const c = await Coupon.findOne({ storeId, code: cart.couponCode }).lean();
    coupon = c ? toCouponRule(c) : null;
  }
  let isFirstOrder = opts.isFirstOrder ?? true;
  if (opts.isFirstOrder === undefined && o.customerId) {
    const c = await Customer.findOne({ storeId, _id: new Types.ObjectId(o.customerId) }).select("ordersCount").lean();
    isFirstOrder = !c || c.ordersCount === 0;
  }
  const pricing = priceCart({
    lines: valid.map((b) => ({ productId: b.line.productId, variantId: b.line.variantId, unitPrice: b.line.unitPrice, qty: b.line.qty, collectionIds: (b.p?.collectionIds ?? []).map(String), taxRateBp: b.p?.taxRateBp ?? 0 })),
    coupon,
    couponContext: { isFirstOrder, now: new Date() },
    shipping: rules.shipping,
    cod: rules.cod,
    address: opts.address ?? null,
    paymentMethod: "COD",
  });
  if (cart?.couponCode && !coupon) pricing.coupon = { code: cart.couponCode, applied: false, error: "This coupon code is not valid" };
  return { lines: built.map((b) => b.line), pricing, couponCode: cart?.couponCode ?? null, hasIssues: built.some((b) => b.line.issue) };
}

export async function cartCount(o: CartOwner): Promise<number> {
  const cart = await findCart(o);
  return (cart?.items as CartItem[] | undefined)?.reduce((a, i) => a + (i.qty ?? 0), 0) ?? 0;
}

/* ───────────── Wishlist ───────────── */

function wishFilter(o: CartOwner) {
  const storeId = new Types.ObjectId(o.storeId);
  if (o.customerId) return { storeId, customerId: new Types.ObjectId(o.customerId) };
  if (o.guestToken) return { storeId, token: sha256(o.guestToken) };
  return null;
}

export async function toggleWishlist(o: CartOwner, productId: string): Promise<boolean> {
  if (!/^[a-f0-9]{24}$/.test(productId)) throw new AppError("NOT_FOUND", "Product not found");
  const f = wishFilter(o);
  if (!f) throw new AppError("BAD_REQUEST", "Wishlist unavailable");
  const pid = new Types.ObjectId(productId);
  if (!(await Product.exists({ storeId: f.storeId, _id: pid, status: "ACTIVE" }))) throw new AppError("NOT_FOUND", "Product not found");
  const existing = await Wishlist.findOne({ ...f, productIds: pid }).select("_id").lean();
  if (existing) {
    await Wishlist.updateOne(f, { $pull: { productIds: pid } });
    return false;
  }
  await Wishlist.updateOne(f, { $addToSet: { productIds: pid }, $setOnInsert: f }, { upsert: true });
  return true;
}

export async function wishlistIds(o: CartOwner): Promise<string[]> {
  const f = wishFilter(o);
  if (!f) return [];
  const w = await Wishlist.findOne(f).lean();
  return (w?.productIds ?? []).map(String);
}
