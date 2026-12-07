import { z } from "zod";
import { HEX_COLOR_RE } from "@/lib/security/css";

/**
 * Theme settings: the merchant-editable design tokens. Values are strictly enumerated or
 * hex colors so they can be emitted as scoped CSS variables without any CSS injection risk.
 */
export const FONT_IDS = [
  "inter",
  "manrope",
  "dm-sans",
  "poppins",
  "outfit",
  "space-grotesk",
  "playfair",
  "cormorant",
  "fraunces",
  "lora",
] as const;
export type FontId = (typeof FONT_IDS)[number];

export const FONT_LABELS: Record<FontId, string> = {
  inter: "Inter",
  manrope: "Manrope",
  "dm-sans": "DM Sans",
  poppins: "Poppins",
  outfit: "Outfit",
  "space-grotesk": "Space Grotesk",
  playfair: "Playfair Display",
  cormorant: "Cormorant Garamond",
  fraunces: "Fraunces",
  lora: "Lora",
};

const hex = z.string().regex(HEX_COLOR_RE, "Use a hex color like #1A1A1A");

export const themeSettingsSchema = z.object({
  colors: z.object({
    primary: hex,
    secondary: hex,
    background: hex,
    surface: hex,
    text: hex,
    muted: hex,
    border: hex,
    sale: hex,
  }),
  typography: z.object({
    headingFont: z.enum(FONT_IDS),
    bodyFont: z.enum(FONT_IDS),
    scale: z.enum(["sm", "md", "lg"]),
    headingWeight: z.enum(["400", "500", "600", "700", "800"]),
    headingCase: z.enum(["normal", "uppercase"]),
    letterSpacing: z.enum(["tight", "normal", "wide"]),
  }),
  buttons: z.object({
    style: z.enum(["solid", "outline", "soft"]),
    shape: z.enum(["square", "rounded", "pill"]),
    uppercase: z.boolean(),
  }),
  radius: z.enum(["none", "sm", "md", "lg"]),
  containerWidth: z.enum(["narrow", "default", "wide"]),
  header: z.object({
    layout: z.enum(["classic", "centered", "search"]),
    sticky: z.boolean(),
    transparentOnHero: z.boolean(),
  }),
  productCard: z.object({
    layout: z.enum(["standard", "minimal", "overlay", "compact"]),
    imageRatio: z.enum(["square", "portrait", "landscape"]),
    showVendor: z.boolean(),
    showRating: z.boolean(),
    showDiscountBadge: z.boolean(),
    hoverSecondImage: z.boolean(),
  }),
  grid: z.object({
    density: z.enum(["comfortable", "compact"]),
    columnsDesktop: z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
    columnsMobile: z.union([z.literal(1), z.literal(2)]),
  }),
  productPage: z.object({
    galleryLayout: z.enum(["thumbnails", "stacked"]),
    showRelated: z.boolean(),
    stickyAddToCart: z.boolean(),
  }),
  animation: z.enum(["none", "subtle", "expressive"]),
});

export type ThemeSettings = z.infer<typeof themeSettingsSchema>;

export const RADIUS_PX: Record<ThemeSettings["radius"], string> = { none: "0px", sm: "4px", md: "10px", lg: "18px" };
export const CONTAINER_PX: Record<ThemeSettings["containerWidth"], string> = {
  narrow: "1080px",
  default: "1280px",
  wide: "1520px",
};
export const SCALE: Record<ThemeSettings["typography"]["scale"], string> = { sm: "0.94", md: "1", lg: "1.08" };
export const TRACKING: Record<ThemeSettings["typography"]["letterSpacing"], string> = {
  tight: "-0.02em",
  normal: "0em",
  wide: "0.06em",
};

/** Deep-merges partial merchant settings over theme defaults and validates the result. */
export function resolveThemeSettings(defaults: ThemeSettings, partial: unknown): ThemeSettings {
  const parsed = themeSettingsSchema.safeParse(deepMerge(defaults, partial));
  return parsed.success ? parsed.data : defaults;
}

/** Strict variant used on save/publish: invalid overrides are an error, not silently dropped. */
export function validateThemeOverrides(defaults: ThemeSettings, partial: unknown): { ok: true } | { ok: false; message: string } {
  const parsed = themeSettingsSchema.safeParse(deepMerge(defaults, partial));
  if (parsed.success) return { ok: true };
  const i = parsed.error.issues[0];
  return { ok: false, message: `Theme setting ${i.path.join(".")}: ${i.message}` };
}

function deepMerge<T>(base: T, patch: unknown): T {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    const cur = out[k];
    out[k] =
      cur && typeof cur === "object" && !Array.isArray(cur) && v && typeof v === "object" && !Array.isArray(v)
        ? deepMerge(cur, v)
        : v;
  }
  return out as T;
}
