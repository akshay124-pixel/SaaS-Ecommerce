import type { ThemeSettings } from "./settings";
import { makeSection, newId, type SectionInstance, type SitePage, type SiteContent, type Navigation } from "@/features/builder/site-schema";

/**
 * Theme registration interface.
 *
 * A theme is: design-token defaults + structural variants (header layout, card layout, …)
 * + a starter homepage. Themes never contain merchant content; starter sections only hold
 * neutral, clearly editable copy and no fabricated products, reviews or numbers.
 *
 * To add a theme: add a ThemeDefinition here and (optionally) theme-scoped CSS under
 * `.theme-<id>` in app/globals.css. See docs/THEME_ENGINE.md.
 */
export interface ThemeDefinition {
  id: string;
  name: string;
  tagline: string;
  description: string;
  bestFor: string[];
  premium: boolean;
  version: number;
  defaults: ThemeSettings;
  headerDefaults?: Record<string, unknown>;
  footerDefaults?: Record<string, unknown>;
  homeTemplate: () => SectionInstance[];
  /** Small palette for theme cards. */
  swatch: string[];
}

const atelier: ThemeDefinition = {
  id: "atelier",
  name: "Atelier",
  tagline: "Editorial luxury for fashion & premium brands",
  description: "Serif typography, generous whitespace, tall product photography and refined motion.",
  bestFor: ["Fashion boutiques", "Jewelry", "Cosmetics", "Premium labels"],
  premium: true,
  version: 1,
  swatch: ["#F7F3EE", "#1F1B16", "#A67C52", "#E8DFD3"],
  defaults: {
    colors: { primary: "#1F1B16", secondary: "#A67C52", background: "#F7F3EE", surface: "#FFFFFF", text: "#1F1B16", muted: "#6F665C", border: "#E3D9CC", sale: "#9C3D2E" },
    typography: { headingFont: "cormorant", bodyFont: "manrope", scale: "lg", headingWeight: "500", headingCase: "normal", letterSpacing: "normal" },
    buttons: { style: "solid", shape: "square", uppercase: true },
    radius: "none",
    containerWidth: "wide",
    header: { layout: "centered", sticky: true, transparentOnHero: false },
    productCard: { layout: "minimal", imageRatio: "portrait", showVendor: false, showRating: false, showDiscountBadge: false, hoverSecondImage: true },
    grid: { density: "comfortable", columnsDesktop: 4, columnsMobile: 2 },
    productPage: { galleryLayout: "stacked", showRelated: true, stickyAddToCart: true },
    animation: "expressive",
  },
  footerDefaults: { layout: "centered" },
  homeTemplate: () => [
    makeSection("hero-banner", { eyebrow: "The new collection", heading: "Crafted to be treasured", body: "Add a hero image that captures your brand.", layout: "overlay", height: "screen", align: "left", verticalAlign: "bottom", overlayOpacity: 30 }),
    makeSection("new-arrivals", { eyebrow: "Just in", heading: "New arrivals", columns: 4, align: "center" }),
    makeSection("split-image-text", { eyebrow: "Our atelier", heading: "Designed slowly, made to last", body: "Share the story of your craft, materials and the people behind your brand.", imagePosition: "right" }),
    makeSection("collection-list", { heading: "Shop the collections", columns: 3 }),
    makeSection("brand-story", { eyebrow: "Our promise", statement: "Write a short, honest statement about what your brand stands for." }),
    makeSection("newsletter", { heading: "Join the list", body: "Early access to new collections and private events." }),
  ],
};

const minimal: ThemeDefinition = {
  id: "minimal",
  name: "Minimal",
  tagline: "Clean, modern and works for any catalog",
  description: "Neutral palette, highly readable type and a flexible product grid.",
  bestFor: ["General retail", "Home decor", "Gifts", "Footwear", "Furniture"],
  premium: false,
  version: 1,
  swatch: ["#FFFFFF", "#111827", "#4F46E5", "#F3F4F6"],
  defaults: {
    colors: { primary: "#111827", secondary: "#4F46E5", background: "#FFFFFF", surface: "#F6F7F9", text: "#111827", muted: "#6B7280", border: "#E5E7EB", sale: "#DC2626" },
    typography: { headingFont: "inter", bodyFont: "inter", scale: "md", headingWeight: "600", headingCase: "normal", letterSpacing: "tight" },
    buttons: { style: "solid", shape: "rounded", uppercase: false },
    radius: "md",
    containerWidth: "default",
    header: { layout: "classic", sticky: true, transparentOnHero: false },
    productCard: { layout: "standard", imageRatio: "square", showVendor: true, showRating: true, showDiscountBadge: true, hoverSecondImage: true },
    grid: { density: "comfortable", columnsDesktop: 4, columnsMobile: 2 },
    productPage: { galleryLayout: "thumbnails", showRelated: true, stickyAddToCart: true },
    animation: "subtle",
  },
  homeTemplate: () => [
    makeSection("hero-banner", { eyebrow: "Welcome", heading: "Everyday essentials, thoughtfully made", body: "Introduce your store in one sentence.", layout: "split", height: "md", align: "left" }),
    makeSection("benefits", {}),
    makeSection("category-grid", { heading: "Shop by category", tileStyle: "image" }),
    makeSection("featured-products", { heading: "Featured products", source: "newest" }),
    makeSection("split-image-text", { heading: "About us", body: "Tell customers who you are and why you started.", imagePosition: "left" }),
    makeSection("faq", {}),
  ],
};

const market: ThemeDefinition = {
  id: "market",
  name: "Market",
  tagline: "Conversion-focused retail with search up front",
  description: "Category navigation, promo-first layout, dense product grids and clear offers.",
  bestFor: ["Electronics", "Large catalogs", "Grocery & general stores", "Deals-led brands"],
  premium: false,
  version: 1,
  swatch: ["#F3F4F6", "#0F172A", "#2563EB", "#F59E0B"],
  defaults: {
    colors: { primary: "#2563EB", secondary: "#F59E0B", background: "#F3F4F6", surface: "#FFFFFF", text: "#0F172A", muted: "#64748B", border: "#E2E8F0", sale: "#E11D48" },
    typography: { headingFont: "dm-sans", bodyFont: "dm-sans", scale: "sm", headingWeight: "700", headingCase: "normal", letterSpacing: "tight" },
    buttons: { style: "solid", shape: "rounded", uppercase: false },
    radius: "lg",
    containerWidth: "wide",
    header: { layout: "search", sticky: true, transparentOnHero: false },
    productCard: { layout: "compact", imageRatio: "square", showVendor: true, showRating: true, showDiscountBadge: true, hoverSecondImage: false },
    grid: { density: "compact", columnsDesktop: 5, columnsMobile: 2 },
    productPage: { galleryLayout: "thumbnails", showRelated: true, stickyAddToCart: true },
    animation: "subtle",
  },
  homeTemplate: () => [
    makeSection("announcement-bar", { messages: [{ text: "Cash on delivery available across serviceable PIN codes", link: { label: "", href: "" } }] }),
    makeSection("hero-slideshow", { height: "md" }),
    makeSection("category-grid", { heading: "Top categories", tileStyle: "circle", columns: 6 }),
    makeSection("promo-banner", { eyebrow: "Offer", heading: "Describe your current offer", variant: "solid" }),
    makeSection("best-sellers", { heading: "Best sellers", columns: 5, limit: 10 }),
    makeSection("new-arrivals", { heading: "New arrivals", columns: 5, limit: 10, layout: "carousel" }),
    makeSection("benefits", { layout: "cards" }),
  ],
};

export const THEMES: ThemeDefinition[] = [atelier, minimal, market];
const BY_ID = new Map(THEMES.map((t) => [t.id, t]));

export function getTheme(id: string | null | undefined): ThemeDefinition {
  return BY_ID.get(id ?? "") ?? minimal;
}
export function isThemeId(id: string): boolean {
  return BY_ID.has(id);
}

/** Policy pages start as drafts with no invented legal text: merchants must write them. */
function policyPage(slug: string, title: string): SitePage {
  return {
    id: newId("p"),
    slug,
    title,
    type: "policy",
    status: "draft",
    showInNav: false,
    seo: { title: "", description: "" },
    sections: [makeSection("rich-text", { heading: title, html: "", style: { background: "", textColor: "", paddingTop: "lg", paddingBottom: "lg", width: "narrow", animation: "none", hideOnMobile: false, hideOnDesktop: false } })],
  };
}

export const POLICY_PAGES = [
  { slug: "shipping-policy", title: "Shipping policy" },
  { slug: "return-policy", title: "Return & refund policy" },
  { slug: "privacy-policy", title: "Privacy policy" },
  { slug: "terms", title: "Terms & conditions" },
] as const;

/** Builds the initial site for a brand-new store from a theme (no fake business content). */
export function initialSite(themeId: string, storeName: string): SiteContent {
  const theme = getTheme(themeId);
  const home: SitePage = { id: newId("p"), slug: "", title: "Home", type: "home", status: "live", showInNav: false, seo: { title: "", description: "" }, sections: theme.homeTemplate() };
  const about: SitePage = {
    id: newId("p"),
    slug: "about",
    title: "About us",
    type: "about",
    status: "live",
    showInNav: true,
    seo: { title: "", description: "" },
    sections: [makeSection("rich-text", { eyebrow: "About", heading: `About ${storeName}`, html: "<p>Tell your customers who you are, what you make and why it matters.</p>", align: "center" })],
  };
  const contact: SitePage = { id: newId("p"), slug: "contact", title: "Contact", type: "contact", status: "live", showInNav: true, seo: { title: "", description: "" }, sections: [makeSection("contact-form", {})] };
  const faq: SitePage = { id: newId("p"), slug: "faq", title: "FAQ", type: "faq", status: "draft", showInNav: false, seo: { title: "", description: "" }, sections: [makeSection("faq", { items: [] })] };
  const policies = POLICY_PAGES.map((p) => policyPage(p.slug, p.title));
  const navigation: Navigation = {
    header: [
      { id: newId("n"), label: "Shop", href: "/shop", children: [] },
      { id: newId("n"), label: "About", href: "/pages/about", children: [] },
      { id: newId("n"), label: "Contact", href: "/pages/contact", children: [] },
    ],
    footer: [
      { id: newId("n"), title: "Shop", links: [{ id: newId("n"), label: "All products", href: "/shop" }, { id: newId("n"), label: "Search", href: "/search" }] },
      { id: newId("n"), title: "Help", links: [{ id: newId("n"), label: "Contact us", href: "/pages/contact" }, { id: newId("n"), label: "Track order", href: "/account/orders" }] },
    ],
  };
  return {
    themeId: theme.id,
    themeSettings: {},
    globals: { header: { ...(theme.headerDefaults ?? {}) }, footer: { ...(theme.footerDefaults ?? {}) } },
    navigation,
    pages: [home, about, contact, faq, ...policies],
  };
}
