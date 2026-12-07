import { describe, expect, it } from "vitest";
import { parseMajor, toMajorString, percentOf, formatMoney, discountPercent } from "@/lib/money";
import { priceCart, allocate, computeCouponDiscount, isServiceable, shippingFor, type CouponRule, type ShippingRules, type CodRules } from "@/features/checkout/pricing";

const shipping: ShippingRules = { flatRate: 5000, freeAbove: 99900, serviceability: "ALL_INDIA", pincodePrefixes: [], states: [], zones: [] };
const cod: CodRules = { enabled: true, minOrder: 0, maxOrder: 5_000_000, fee: 2500 };
const coupon = (o: Partial<CouponRule> = {}): CouponRule => ({ code: "SAVE10", type: "PERCENT", value: 1000, minSubtotal: 0, maxDiscount: null, startsAt: null, endsAt: null, usageLimit: null, usedCount: 0, productIds: [], collectionIds: [], firstOrderOnly: false, active: true, ...o });
const line = (price: number, qty: number, extra: Partial<{ productId: string; collectionIds: string[]; taxRateBp: number }> = {}) => ({ productId: extra.productId ?? "p1", variantId: "v1", unitPrice: price, qty, collectionIds: extra.collectionIds ?? [], taxRateBp: extra.taxRateBp ?? 0 });

describe("money", () => {
  it("parses and formats exact minor units", () => {
    expect(parseMajor("1,299.50")).toBe(129950);
    expect(parseMajor("10")).toBe(1000);
    expect(parseMajor("0.05")).toBe(5);
    expect(() => parseMajor("1.999")).toThrow();
    expect(() => parseMajor("-5")).toThrow();
    expect(toMajorString(129950)).toBe("1299.50");
    expect(toMajorString(-5)).toBe("-0.05");
    expect(formatMoney(129950)).toContain("1,299.5");
  });
  it("rounds percentages half-up without floats drifting", () => {
    expect(percentOf(999, 1000)).toBe(100); // 99.9 → 100
    expect(percentOf(105, 1000)).toBe(11); // 10.5 → 11
    expect(percentOf(0, 1000)).toBe(0);
    expect(discountPercent(2000, 1500)).toBe(25);
    expect(discountPercent(1000, 1500)).toBe(0);
  });
});

describe("pricing engine", () => {
  it("computes subtotal, shipping and COD fee", () => {
    const r = priceCart({ lines: [line(30000, 2)], shipping, cod, paymentMethod: "COD", address: { state: "Delhi", pincode: "110001" } });
    expect(r.subtotal).toBe(60000);
    expect(r.shippingFee).toBe(5000);
    expect(r.codFee).toBe(2500);
    expect(r.total).toBe(67500);
  });
  it("applies free shipping on the post-discount subtotal", () => {
    const r = priceCart({ lines: [line(100000, 1)], coupon: coupon({ value: 1000 }), couponContext: { isFirstOrder: false, now: new Date() }, shipping, cod });
    expect(r.discount).toBe(10000);
    expect(r.shippingFee).toBe(5000); // 90,000 < 99,900 threshold after discount
  });
  it("caps percentage discounts with maxDiscount and never goes negative", () => {
    expect(computeCouponDiscount(coupon({ value: 5000, maxDiscount: 20000 }), 100000)).toBe(20000);
    expect(computeCouponDiscount(coupon({ type: "FIXED", value: 999999 }), 50000)).toBe(50000);
    const r = priceCart({ lines: [line(500, 1)], coupon: coupon({ type: "FIXED", value: 100000 }), couponContext: { isFirstOrder: false, now: new Date() }, shipping: { ...shipping, flatRate: 0 }, cod: { ...cod, fee: 0 } });
    expect(r.total).toBe(0);
  });
  it("restricts coupons to eligible products / collections", () => {
    const c = coupon({ value: 5000, collectionIds: ["c1"] });
    const r = priceCart({ lines: [line(10000, 1, { collectionIds: ["c1"] }), line(10000, 1, { productId: "p2" })], coupon: c, couponContext: { isFirstOrder: false, now: new Date() }, shipping, cod });
    expect(r.discount).toBe(5000);
    expect(r.lineDiscounts).toEqual([5000, 0]);
  });
  it("rejects expired, exhausted, first-order and minimum-spend violations", () => {
    const ctx = { isFirstOrder: false, now: new Date("2026-06-01") };
    const run = (c: CouponRule) => priceCart({ lines: [line(10000, 1)], coupon: c, couponContext: ctx, shipping, cod }).coupon!;
    expect(run(coupon({ endsAt: new Date("2026-05-01") })).error).toMatch(/expired/);
    expect(run(coupon({ startsAt: new Date("2026-07-01") })).error).toMatch(/not active yet/);
    expect(run(coupon({ usageLimit: 5, usedCount: 5 })).error).toMatch(/usage limit/);
    expect(run(coupon({ firstOrderOnly: true })).error).toMatch(/first order/);
    expect(run(coupon({ minSubtotal: 50000 })).error).toMatch(/Add items/);
    expect(run(coupon({ active: false })).error).toMatch(/not active/);
  });
  it("allocates discounts exactly across lines", () => {
    const parts = allocate(1000, [333, 333, 334]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(allocate(0, [1, 2])).toEqual([0, 0]);
  });
  it("computes inclusive GST", () => {
    const r = priceCart({ lines: [line(11800, 1, { taxRateBp: 1800 })], shipping: { ...shipping, flatRate: 0 }, cod });
    expect(r.taxIncluded).toBe(1800);
  });
  it("enforces COD min/max and serviceability", () => {
    const r1 = priceCart({ lines: [line(10000, 1)], shipping, cod: { ...cod, minOrder: 50000 }, paymentMethod: "COD" });
    expect(r1.cod.available).toBe(false);
    expect(r1.codFee).toBe(0);
    expect(isServiceable({ ...shipping, serviceability: "PINCODE_PREFIXES", pincodePrefixes: ["11"] }, { state: "Delhi", pincode: "110001" })).toBe(true);
    expect(isServiceable({ ...shipping, serviceability: "PINCODE_PREFIXES", pincodePrefixes: ["11"] }, { state: "Kerala", pincode: "682001" })).toBe(false);
    expect(isServiceable({ ...shipping, serviceability: "STATES", states: ["Kerala"] }, { state: "kerala", pincode: "682001" })).toBe(true);
  });
  it("uses zone rates when the state matches a zone", () => {
    const rules = { ...shipping, zones: [{ name: "North East", states: ["Assam"], rate: 12000, freeAbove: null }] };
    expect(shippingFor(rules, 200000, { state: "Assam" })).toBe(12000);
    expect(shippingFor(rules, 200000, { state: "Delhi" })).toBe(0);
  });
});
