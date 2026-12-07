import { z } from "zod";
import { BUSINESS_CATEGORIES, TIMEZONES } from "@/config/store";
import { validateStoreSlug } from "@/lib/security/slug";
import { emailSchema, phoneSchema } from "@/features/auth/schemas";
import { HEX_COLOR_RE } from "@/lib/security/css";

export const storeSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .superRefine((v, ctx) => {
    const err = validateStoreSlug(v);
    if (err) ctx.addIssue({ code: "custom", message: err });
  });

export const createStoreSchema = z.object({
  name: z.string().trim().min(2, "Enter your business name").max(80),
  slug: storeSlugSchema,
  category: z.enum(BUSINESS_CATEGORIES.map((c) => c.value) as [string, ...string[]]),
  email: emailSchema,
  phone: phoneSchema,
  country: z.literal("IN").default("IN"),
  currency: z.literal("INR").default("INR"),
  timezone: z.enum(TIMEZONES).default("Asia/Kolkata"),
});
export type CreateStoreInput = z.infer<typeof createStoreSchema>;

const mediaRef = z.object({ url: z.string().max(600), assetId: z.string().regex(/^[a-f0-9]{24}$/).nullable() }).nullable();

export const storeProfileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).default(""),
  email: emailSchema,
  phone: phoneSchema,
  timezone: z.enum(TIMEZONES),
  category: z.enum(BUSINESS_CATEGORIES.map((c) => c.value) as [string, ...string[]]),
});

export const brandSchema = z.object({
  logo: mediaRef,
  favicon: mediaRef,
  description: z.string().trim().max(500).default(""),
  primary: z.string().regex(HEX_COLOR_RE),
  secondary: z.string().regex(HEX_COLOR_RE),
  headingFont: z.string().max(40),
  bodyFont: z.string().max(40),
});
