import type { FontId } from "@/features/themes/settings";

const FALLBACK: Record<FontId, string> = {
  inter: "ui-sans-serif, system-ui, sans-serif",
  manrope: "ui-sans-serif, system-ui, sans-serif",
  "dm-sans": "ui-sans-serif, system-ui, sans-serif",
  poppins: "ui-sans-serif, system-ui, sans-serif",
  outfit: "ui-sans-serif, system-ui, sans-serif",
  "space-grotesk": "ui-sans-serif, system-ui, sans-serif",
  playfair: "ui-serif, Georgia, serif",
  cormorant: "ui-serif, Georgia, serif",
  fraunces: "ui-serif, Georgia, serif",
  lora: "ui-serif, Georgia, serif",
};

/** CSS font-family value for a theme font id (ids are enum-validated). */
export function fontStack(id: FontId): string {
  return `var(--font-${id}), ${FALLBACK[id]}`;
}
