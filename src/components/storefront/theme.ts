import type { CSSProperties } from "react";
import { RADIUS_PX, CONTAINER_PX, SCALE, TRACKING, type ThemeSettings } from "@/features/themes/settings";
import { readableOn } from "@/lib/security/css";
import { fontStack } from "@/lib/ui/font-stack";

/** Converts validated theme settings into scoped CSS custom properties. */
export function themeStyle(t: ThemeSettings): CSSProperties {
  const btnRadius = t.buttons.shape === "pill" ? "999px" : t.buttons.shape === "square" ? "0px" : RADIUS_PX[t.radius === "none" ? "sm" : t.radius];
  return {
    "--sf-primary": t.colors.primary,
    "--sf-on-primary": readableOn(t.colors.primary),
    "--sf-secondary": t.colors.secondary,
    "--sf-on-secondary": readableOn(t.colors.secondary),
    "--sf-bg": t.colors.background,
    "--sf-surface": t.colors.surface,
    "--sf-text": t.colors.text,
    "--sf-muted": t.colors.muted,
    "--sf-border": t.colors.border,
    "--sf-sale": t.colors.sale,
    "--sf-font-heading": fontStack(t.typography.headingFont),
    "--sf-font-body": fontStack(t.typography.bodyFont),
    "--sf-scale": SCALE[t.typography.scale],
    "--sf-heading-weight": t.typography.headingWeight,
    "--sf-heading-case": t.typography.headingCase === "uppercase" ? "uppercase" : "none",
    "--sf-tracking": TRACKING[t.typography.letterSpacing],
    "--sf-radius": RADIUS_PX[t.radius],
    "--sf-btn-radius": btnRadius,
    "--sf-btn-case": t.buttons.uppercase ? "uppercase" : "none",
    "--sf-btn-tracking": t.buttons.uppercase ? "0.08em" : "0",
    "--sf-container": CONTAINER_PX[t.containerWidth],
  } as CSSProperties;
}

export const RATIO_CLASS: Record<"square" | "portrait" | "landscape", string> = {
  square: "aspect-square",
  portrait: "aspect-[3/4]",
  landscape: "aspect-[4/3]",
};
