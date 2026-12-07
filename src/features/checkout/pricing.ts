import { percentOf, type Minor } from "@/lib/money";

/**
 * Server-authoritative pricing engine (pure). All amounts are integer paise.
 *
 * Order of operations (deterministic):
 *   1. subtotal = Σ unitPrice × qty (prices are GST-inclusive)
 *   2. coupon discount on eligible lines, capped by maxDiscount and eligible subtotal
 *   3. shipping from zone/flat rate; free-shipping threshold compared to (subtotal − discount)
 *   4. COD fee if paying by COD
 *   5. total = subtotal − discount + shipping + codFee   (never negative)
 */
export type PricingLine = {
  productId: string;
  variantId: string;
  unitPrice: Minor;
  qty: number;
  collectionIds: string[];
  taxRateBp: number;
};

export type CouponRule = {
  code: string;
  type: "PERCENT" | "FIXED";
  value: number;
  minSubtotal: Minor;
  maxDiscount: Minor | null;
  startsAt: Date | null;
  endsAt: Date | null;
  usageLimit: number | null;
  usedCount: number;
  productIds: string[];
  collectionIds: string[];
  firstOrderOnly: boolean;
  active: boolean;
};

export type ShippingRules = {
  flatRate: Minor;
  freeAbove: Minor | null;
  serviceability: "ALL_INDIA" | "PINCODE_PREFIXES" | "STATES";
  pincodePrefixes: string[];
  states: string[];
  zones: { name: string; states: string[]; rate: Minor; freeAbove: Minor | null }[];
};

export type CodRules = { enabled: boolean; minOrder: Minor; maxOrder: Minor; fee: Minor };

export type PricingInput = {
  lines: PricingLine[];
  coupon?: CouponRule | null;
  couponContext?: { isFirstOrder: boolean; now: Date };
  shipping: ShippingRules;
  cod: CodRules;
  address?: { state: string; pincode: string } | null;
  paymentMethod?: "COD";
};

export type PricingResult = {
  subtotal: Minor;
  discount: Minor;
  lineDiscounts: Minor[];
  shippingFee: Minor;
  codFee: Minor;
  taxIncluded: Minor;
  total: Minor;
  coupon: { code: string; applied: boolean; error: string | null } | null;
  serviceable: boolean;
  cod: { available: boolean; reason: string | null };
  itemCount: number;
};

export function couponIneligibility(c: CouponRule, subtotal: Minor, ctx: { isFirstOrder: boolean; now: Date }, eligibleSubtotal: Minor): string | null {
  if (!c.active) return "This coupon is not active";
  if (c.startsAt && ctx.now < c.startsAt) return "This coupon is not active yet";
  if (c.endsAt && ctx.now > c.endsAt) return "This coupon has expired";
  if (c.usageLimit !== null && c.usedCount >= c.usageLimit) return "This coupon has reached its usage limit";
  if (c.firstOrderOnly && !ctx.isFirstOrder) return "This coupon is only valid on your first order";
  if (subtotal < c.minSubtotal) return `Add items worth ₹${Math.ceil((c.minSubtotal - subtotal) / 100)} more to use this coupon`;
  if (eligibleSubtotal <= 0) return "This coupon does not apply to the items in your cart";
  return null;
}

export function lineIsEligible(c: CouponRule, l: PricingLine): boolean {
  if (!c.productIds.length && !c.collectionIds.length) return true;
  return c.productIds.includes(l.productId) || l.collectionIds.some((id) => c.collectionIds.includes(id));
}

export function computeCouponDiscount(c: CouponRule, eligibleSubtotal: Minor): Minor {
  let d = c.type === "PERCENT" ? percentOf(eligibleSubtotal, c.value) : c.value;
  if (c.maxDiscount !== null && c.maxDiscount >= 0) d = Math.min(d, c.maxDiscount);
  return Math.max(0, Math.min(d, eligibleSubtotal));
}

/** Allocates a discount across lines proportionally (largest remainder → exact sum). */
export function allocate(total: Minor, weights: Minor[]): Minor[] {
  const sumW = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || sumW <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sumW);
  const floors = raw.map(Math.floor);
  let rem = total - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (rem <= 0) break;
    floors[i]++;
    rem--;
  }
  return floors;
}

export function isServiceable(rules: ShippingRules, address: { state: string; pincode: string } | null | undefined): boolean {
  if (!address) return true;
  if (rules.serviceability === "ALL_INDIA") return /^\d{6}$/.test(address.pincode);
  if (rules.serviceability === "PINCODE_PREFIXES") return rules.pincodePrefixes.some((p) => p && address.pincode.startsWith(p));
  return rules.states.map((s) => s.toLowerCase()).includes(address.state.toLowerCase());
}

export function shippingFor(rules: ShippingRules, netSubtotal: Minor, address: { state: string } | null | undefined): Minor {
  if (netSubtotal <= 0) return 0;
  const zone = address ? rules.zones.find((z) => z.states.map((s) => s.toLowerCase()).includes(address.state.toLowerCase())) : undefined;
  const rate = zone ? zone.rate : rules.flatRate;
  const freeAbove = zone ? zone.freeAbove : rules.freeAbove;
  if (freeAbove !== null && freeAbove !== undefined && netSubtotal >= freeAbove) return 0;
  return Math.max(0, rate);
}

export function priceCart(input: PricingInput): PricingResult {
  const lineTotals = input.lines.map((l) => l.unitPrice * l.qty);
  const subtotal = lineTotals.reduce((a, b) => a + b, 0);
  const itemCount = input.lines.reduce((a, l) => a + l.qty, 0);
  let discount = 0;
  let lineDiscounts = input.lines.map(() => 0);
  let coupon: PricingResult["coupon"] = null;

  if (input.coupon) {
    const c = input.coupon;
    const eligible = input.lines.map((l) => lineIsEligible(c, l));
    const eligibleSubtotal = lineTotals.reduce((a, t, i) => a + (eligible[i] ? t : 0), 0);
    const ctx = input.couponContext ?? { isFirstOrder: false, now: new Date() };
    const error = couponIneligibility(c, subtotal, ctx, eligibleSubtotal);
    if (error) coupon = { code: c.code, applied: false, error };
    else {
      discount = computeCouponDiscount(c, eligibleSubtotal);
      lineDiscounts = allocate(discount, lineTotals.map((t, i) => (eligible[i] ? t : 0)));
      coupon = { code: c.code, applied: true, error: null };
    }
  }

  const net = subtotal - discount;
  const serviceable = isServiceable(input.shipping, input.address);
  const shippingFee = shippingFor(input.shipping, net, input.address);
  const preCod = net + shippingFee;
  let codReason: string | null = null;
  if (!input.cod.enabled) codReason = "Cash on delivery is not available for this store";
  else if (preCod < input.cod.minOrder) codReason = `Cash on delivery is available on orders above ₹${Math.ceil(input.cod.minOrder / 100)}`;
  else if (preCod > input.cod.maxOrder) codReason = `Cash on delivery is available on orders up to ₹${Math.floor(input.cod.maxOrder / 100)}`;
  const codAvailable = codReason === null;
  const codFee = input.paymentMethod === "COD" && codAvailable && net > 0 ? Math.max(0, input.cod.fee) : 0;
  const taxIncluded = input.lines.reduce((acc, l, i) => {
    const lineNet = lineTotals[i] - lineDiscounts[i];
    return acc + (l.taxRateBp > 0 ? Math.round((lineNet * l.taxRateBp) / (10000 + l.taxRateBp)) : 0);
  }, 0);
  const total = Math.max(0, net + shippingFee + codFee);
  return { subtotal, discount, lineDiscounts, shippingFee, codFee, taxIncluded, total, coupon, serviceable, cod: { available: codAvailable, reason: codReason }, itemCount };
}
