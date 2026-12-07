import { z } from "zod";
import { INDIAN_STATES } from "@/config/store";
import { isSafeHref } from "@/lib/security/url";

const money = z.number().int().min(0).max(100_000_000);
const optionalUrl = z.string().trim().max(300).refine((v) => v === "" || (isSafeHref(v) && /^https:\/\//.test(v)), "Enter a full https:// link").default("");

export const businessSettingsSchema = z.object({
  legalName: z.string().trim().max(120).default(""),
  gstin: z.string().trim().toUpperCase().refine((v) => v === "" || /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v), "Enter a valid 15-character GSTIN").default(""),
  supportEmail: z.union([z.literal(""), z.string().trim().email()]).default(""),
  supportPhone: z.string().trim().max(20).default(""),
  whatsapp: z.string().trim().refine((v) => v === "" || /^\+?\d{10,15}$/.test(v), "Enter digits only, e.g. 919876543210").default(""),
  invoicePrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{1,10}$/, "Use up to 10 letters/numbers").default("INV"),
  address: z
    .object({
      name: z.string().trim().max(100).default(""),
      phone: z.string().trim().max(20).default(""),
      line1: z.string().trim().min(3).max(200),
      line2: z.string().trim().max(200).default(""),
      landmark: z.string().trim().max(120).default(""),
      city: z.string().trim().min(2).max(80),
      state: z.enum(INDIAN_STATES),
      pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a valid PIN code"),
      country: z.literal("IN").default("IN"),
    })
    .nullable()
    .default(null),
});

export const socialSettingsSchema = z.object({ instagram: optionalUrl, facebook: optionalUrl, youtube: optionalUrl, x: optionalUrl });

export const shippingSettingsSchema = z
  .object({
    flatRate: money,
    freeAbove: money.nullable(),
    processingDays: z.number().int().min(0).max(30),
    deliveryDaysMin: z.number().int().min(0).max(60),
    deliveryDaysMax: z.number().int().min(0).max(90),
    serviceability: z.enum(["ALL_INDIA", "PINCODE_PREFIXES", "STATES"]),
    pincodePrefixes: z.array(z.string().trim().regex(/^\d{1,6}$/, "PIN prefixes are 1–6 digits")).max(500).default([]),
    states: z.array(z.enum(INDIAN_STATES)).max(40).default([]),
    zones: z.array(z.object({ name: z.string().trim().min(1).max(60), states: z.array(z.enum(INDIAN_STATES)).min(1), rate: money, freeAbove: money.nullable() })).max(10).default([]),
  })
  .superRefine((s, ctx) => {
    if (s.deliveryDaysMax < s.deliveryDaysMin) ctx.addIssue({ code: "custom", path: ["deliveryDaysMax"], message: "Must be at least the minimum" });
    if (s.serviceability === "PINCODE_PREFIXES" && !s.pincodePrefixes.length) ctx.addIssue({ code: "custom", path: ["pincodePrefixes"], message: "Add at least one PIN code prefix" });
    if (s.serviceability === "STATES" && !s.states.length) ctx.addIssue({ code: "custom", path: ["states"], message: "Choose at least one state" });
  });

export const codSettingsSchema = z
  .object({ enabled: z.boolean(), minOrder: money, maxOrder: money, fee: money })
  .refine((c) => c.maxOrder >= c.minOrder, { path: ["maxOrder"], message: "Maximum must be at least the minimum" });

export const checkoutSettingsSchema = z.object({
  guestCheckout: z.boolean(),
  orderNotes: z.boolean(),
  returnsEnabled: z.boolean(),
  returnWindowDays: z.number().int().min(1).max(60),
  customerCanCancelUntil: z.enum(["PLACED", "CONFIRMED", "PROCESSING", "NEVER"]),
  reviewsEnabled: z.boolean(),
  reviewsAutoApprove: z.boolean(),
  orderEmailsToMerchant: z.boolean(),
  lowStockEmails: z.boolean(),
});

export const seoSettingsSchema = z.object({ title: z.string().trim().max(70).default(""), description: z.string().trim().max(170).default("") });
