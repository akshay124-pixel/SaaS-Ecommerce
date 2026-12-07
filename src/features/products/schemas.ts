import { z } from "zod";
import { RESOURCE_SLUG_RE } from "@/lib/security/slug";
import { isAllowedImageUrl } from "@/features/builder/fields";

export const objectIdSchema = z.string().regex(/^[a-f0-9]{24}$/, "Invalid id");
const minor = z.number().int("Amounts must be whole paise").min(0).max(10_000_000_00);

export const imageRefSchema = z.object({
  url: z.string().max(600).refine(isAllowedImageUrl, "Invalid image"),
  assetId: objectIdSchema.nullable().default(null),
  alt: z.string().max(200).default(""),
});

export const seoSchema = z.object({ title: z.string().max(70).default(""), description: z.string().max(170).default("") });

export const variantInputSchema = z.object({
  optionValues: z.array(z.string().trim().min(1).max(40)).max(3),
  sku: z.string().trim().max(64).regex(/^[\w\-./]*$/, "SKU may contain letters, numbers, - _ . /").default(""),
  barcode: z.string().trim().max(64).default(""),
  price: minor,
  mrp: minor.default(0),
  costPrice: minor.default(0),
  weightGrams: z.number().int().min(0).max(1_000_000).default(0),
  initialStock: z.number().int().min(0).max(1_000_000).default(0),
  lowStockThreshold: z.number().int().min(0).max(100_000).default(5),
  image: z.string().max(600).nullable().default(null),
  active: z.boolean().default(true),
});

export const productInputSchema = z
  .object({
    name: z.string().trim().min(2, "Enter a product name").max(160),
    slug: z.string().trim().toLowerCase().max(80).refine((v) => v === "" || RESOURCE_SLUG_RE.test(v), "Use lowercase letters, numbers and hyphens").default(""),
    description: z.string().max(50_000).default(""),
    shortDescription: z.string().trim().max(300).default(""),
    categoryId: objectIdSchema.nullable().default(null),
    collectionIds: z.array(objectIdSchema).max(30).default([]),
    vendor: z.string().trim().max(80).default(""),
    tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(30).default([]),
    status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).default("DRAFT"),
    images: z.array(imageRefSchema).max(15).default([]),
    options: z.array(z.object({ name: z.string().trim().min(1).max(40), values: z.array(z.string().trim().min(1).max(40)).min(1).max(20) })).max(3).default([]),
    attributes: z.array(z.object({ name: z.string().trim().min(1).max(40), value: z.string().trim().min(1).max(200) })).max(30).default([]),
    taxRateBp: z.number().int().min(0).max(5000).default(0),
    weightGrams: z.number().int().min(0).max(1_000_000).default(0),
    dimensionsCm: z.object({ l: z.number().min(0).max(10000), w: z.number().min(0).max(10000), h: z.number().min(0).max(10000) }).nullable().default(null),
    seo: seoSchema.default({ title: "", description: "" }),
    variants: z.array(variantInputSchema).min(1, "Add at least one price").max(100),
  })
  .superRefine((p, ctx) => {
    for (const [i, v] of p.variants.entries()) {
      if (v.mrp && v.mrp < v.price) ctx.addIssue({ code: "custom", path: ["variants", i, "mrp"], message: "MRP cannot be lower than the selling price" });
      if (v.optionValues.length !== p.options.length) ctx.addIssue({ code: "custom", path: ["variants", i], message: "Variant options do not match product options" });
    }
  });
export type ProductInput = z.infer<typeof productInputSchema>;

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(80),
  slug: z.string().trim().toLowerCase().max(80).refine((v) => v === "" || RESOURCE_SLUG_RE.test(v), "Use lowercase letters, numbers and hyphens").default(""),
  parentId: objectIdSchema.nullable().default(null),
  description: z.string().trim().max(1000).default(""),
  image: imageRefSchema.nullable().default(null),
  sortOrder: z.number().int().min(0).max(10000).default(0),
  active: z.boolean().default(true),
  seo: seoSchema.default({ title: "", description: "" }),
});

export const collectionInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(80),
  slug: z.string().trim().toLowerCase().max(80).refine((v) => v === "" || RESOURCE_SLUG_RE.test(v), "Use lowercase letters, numbers and hyphens").default(""),
  description: z.string().trim().max(2000).default(""),
  image: imageRefSchema.nullable().default(null),
  type: z.enum(["MANUAL", "AUTOMATED"]).default("MANUAL"),
  rules: z.array(z.object({ field: z.enum(["tag", "vendor", "category", "price_below", "price_above"]), value: z.string().trim().min(1).max(80) })).max(5).default([]),
  featured: z.boolean().default(false),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10000).default(0),
  seo: seoSchema.default({ title: "", description: "" }),
});

export const inventoryAdjustSchema = z.object({
  variantId: objectIdSchema,
  mode: z.enum(["set", "delta"]),
  value: z.number().int().min(-1_000_000).max(1_000_000),
  reason: z.enum(["ADJUSTMENT", "RESTOCK"]).default("ADJUSTMENT"),
  note: z.string().trim().max(200).default(""),
});
