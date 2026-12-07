import { z } from "zod";
import { HEX_COLOR_RE } from "@/lib/security/css";
import { isSafeHref } from "@/lib/security/url";

/**
 * Field primitives shared by section schemas and the editor's auto-generated controls.
 */

export const colorOrEmpty = z.union([z.literal(""), z.string().regex(HEX_COLOR_RE)]);

/** Images must come from the store's media library (Cloudinary / local media route) or approved hosts. */
export function isAllowedImageUrl(url: string): boolean {
  if (url.startsWith("/api/media/file/")) return !url.includes("..");
  try {
    const u = new URL(url);
    return u.protocol === "https:" && ["res.cloudinary.com", "images.unsplash.com"].includes(u.hostname);
  } catch {
    return false;
  }
}

export const imageSchema = z.object({
  url: z.string().max(600).refine((v) => v === "" || isAllowedImageUrl(v), "Choose an image from your media library"),
  alt: z.string().max(200).default(""),
});
export type ImageValue = z.infer<typeof imageSchema>;
export const emptyImage: ImageValue = { url: "", alt: "" };

export const linkSchema = z.object({
  label: z.string().max(60).default(""),
  href: z
    .string()
    .max(500)
    .refine((v) => v === "" || isSafeHref(v), "Enter a valid link (https://…, /path, mailto: or tel:)")
    .default(""),
});
export type LinkValue = z.infer<typeof linkSchema>;

export const PADDING = ["none", "sm", "md", "lg", "xl"] as const;
export const ANIMATIONS = ["none", "fade", "slide-up", "zoom"] as const;

/** Common presentation settings applied to most sections. */
export const styleSchema = z.object({
  background: colorOrEmpty.default(""),
  textColor: colorOrEmpty.default(""),
  paddingTop: z.enum(PADDING).default("lg"),
  paddingBottom: z.enum(PADDING).default("lg"),
  width: z.enum(["narrow", "default", "full"]).default("default"),
  animation: z.enum(ANIMATIONS).default("fade"),
  hideOnMobile: z.boolean().default(false),
  hideOnDesktop: z.boolean().default(false),
});
export type SectionStyle = z.infer<typeof styleSchema>;
export const defaultStyle: SectionStyle = styleSchema.parse({});

/* ───────────── Editor field descriptors ───────────── */
export type Option = { value: string; label: string };

export type FieldDef =
  | { kind: "text"; key: string; label: string; placeholder?: string; max?: number; help?: string }
  | { kind: "textarea"; key: string; label: string; rows?: number; max?: number; help?: string }
  | { kind: "richtext"; key: string; label: string; help?: string }
  | { kind: "number"; key: string; label: string; min: number; max: number; step?: number; help?: string }
  | { kind: "select"; key: string; label: string; options: Option[]; help?: string }
  | { kind: "segmented"; key: string; label: string; options: Option[] }
  | { kind: "toggle"; key: string; label: string; help?: string }
  | { kind: "color"; key: string; label: string; allowEmpty?: boolean }
  | { kind: "image"; key: string; label: string; help?: string }
  | { kind: "link"; key: string; label: string }
  | { kind: "datetime"; key: string; label: string; help?: string }
  | { kind: "collection"; key: string; label: string }
  | { kind: "category-multi"; key: string; label: string; help?: string }
  | { kind: "product-multi"; key: string; label: string; max: number }
  | { kind: "video"; key: string; label: string; help?: string }
  | { kind: "list"; key: string; label: string; itemLabel: string; max: number; fields: FieldDef[]; newItem: Record<string, unknown>; titleKey: string }
  | { kind: "heading"; label: string };

export const ALIGN_OPTIONS: Option[] = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
];
