import type { ThemeSettings } from "@/features/themes/settings";
import type { Navigation } from "@/features/builder/site-schema";

/** Everything a storefront component needs to render, shared by live, preview and editor. */
export type SfStore = {
  id: string;
  name: string;
  logoUrl: string | null;
  open: boolean;
  contact: { email: string; phone: string; whatsapp: string; address: string };
  social: { instagram: string; facebook: string; youtube: string; x: string };
  reviewsEnabled: boolean;
};

export type SfMode = "live" | "preview" | "editor";

export type SfCtx = {
  base: string; // "" for domains, "/store/<slug>" in path mode
  store: SfStore;
  theme: ThemeSettings;
  mode: SfMode;
  navigation: Navigation;
  policies: { slug: string; title: string }[];
};

/** Resolves a merchant-entered href against the store base (internal paths only). */
export function sfHref(ctx: Pick<SfCtx, "base">, href: string): string {
  if (!href) return ctx.base || "/";
  if (href.startsWith("/") && !href.startsWith("//")) return `${ctx.base}${href === "/" ? "" : href}` || "/";
  return href;
}

export const isExternal = (href: string) => /^(https?:|mailto:|tel:)/.test(href);
