import { z } from "zod";
import { HEX_COLOR_RE } from "@/lib/security/css";

/**
 * AI Studio brand brief: what a merchant tells the AI about their store before generation.
 * Limits mirror the inputs in `components/merchant/ai-studio/brand-brief.tsx`.
 */
export const STYLE_OPTIONS = [
  "AI decides",
  "Luxury",
  "Minimal",
  "Bold",
  "Warm & earthy",
  "Playful",
  "Modern",
  "Natural",
] as const;
export type StudioStyle = (typeof STYLE_OPTIONS)[number];

const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) => text(max).optional();

export const studioBriefSchema = z.object({
  businessName: text(100).min(1),
  category: text(100).min(1),
  description: text(2400).min(1),
  logoAssetId: z.string().min(1).optional(),
  colors: z.array(z.string().regex(HEX_COLOR_RE)).max(4).optional(),
  referenceAssetIds: z.array(z.string().min(1)).max(4).optional(),
  style: z.enum(STYLE_OPTIONS).optional(),
  typography: optionalText(100),
  guidelines: optionalText(900),
  products: optionalText(120),
  audience: optionalText(120),
  pricePositioning: optionalText(120),
  personality: optionalText(120),
  market: optionalText(120),
  location: optionalText(120),
  language: optionalText(120),
  goals: z.array(text(100)).max(8).optional(),
});

export type StudioBrief = z.infer<typeof studioBriefSchema>;
