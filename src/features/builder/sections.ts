import { z } from "zod";
import {
  ALIGN_OPTIONS,
  colorOrEmpty,
  emptyImage,
  imageSchema,
  linkSchema,
  styleSchema,
  type FieldDef,
} from "./fields";

/**
 * Section registry.
 *
 * Every section is configuration only (validated JSON). The registry is imported by the server
 * (validation before save/publish), the editor (controls, defaults) and the renderer map.
 * Adding a section = add a definition here + a renderer in components/storefront/sections.
 */

export type SectionCategory = "Header & navigation" | "Hero" | "Products" | "Content" | "Media" | "Engagement" | "Layout";

export type DataNeed =
  | { kind: "products"; source: "newest" | "best" | "collection" | "manual" | "sale"; collectionId?: string | null; productIds?: string[]; limit: number }
  | { kind: "collection"; collectionId: string | null; limit: number }
  | { kind: "categories"; categoryIds: string[]; limit: number }
  | { kind: "collections"; limit: number };

export interface SectionDefinition<S extends z.ZodTypeAny = z.ZodTypeAny> {
  type: string;
  name: string;
  description: string;
  category: SectionCategory;
  icon: string; // lucide icon name, resolved in the editor
  schemaVersion: number;
  schema: S;
  defaults: z.input<S>;
  fields: FieldDef[];
  /** Global sections (header/footer) are not addable to pages. */
  global?: boolean;
  maxPerPage?: number;
  /** Optional per-theme compatibility (undefined = all themes). */
  themes?: string[];
  /** Server-side data requirements derived from settings. */
  data?: (settings: z.infer<S>) => DataNeed | null;
  /** Upgrades older stored settings to the current schemaVersion. */
  migrate?: (settings: Record<string, unknown>, fromVersion: number) => Record<string, unknown>;
}

function def<S extends z.ZodTypeAny>(d: SectionDefinition<S>): SectionDefinition<S> {
  return d;
}

const align = z.enum(["left", "center", "right"]);
const heading = z.string().max(140);
const body = z.string().max(2000);
const style = styleSchema.default(styleSchema.parse({}));

const textFields = (opts: { heading?: boolean; subheading?: boolean; body?: boolean } = {}): FieldDef[] => [
  ...(opts.subheading ? [{ kind: "text", key: "eyebrow", label: "Eyebrow text", max: 60 } as FieldDef] : []),
  ...(opts.heading !== false ? [{ kind: "text", key: "heading", label: "Heading", max: 140 } as FieldDef] : []),
  ...(opts.body ? [{ kind: "textarea", key: "body", label: "Description", rows: 3, max: 2000 } as FieldDef] : []),
];

const productSourceFields: FieldDef[] = [
  {
    kind: "select",
    key: "source",
    label: "Products to show",
    options: [
      { value: "newest", label: "Newest products" },
      { value: "best", label: "Best sellers" },
      { value: "sale", label: "On sale" },
      { value: "collection", label: "From a collection" },
      { value: "manual", label: "Hand-picked products" },
    ],
  },
  { kind: "collection", key: "collectionId", label: "Collection" },
  { kind: "product-multi", key: "productIds", label: "Products", max: 24 },
  { kind: "number", key: "limit", label: "Number of products", min: 2, max: 24 },
];

const productSectionSchema = z.object({
  eyebrow: z.string().max(60).default(""),
  heading: heading.default("Featured products"),
  body: body.default(""),
  source: z.enum(["newest", "best", "collection", "manual", "sale"]).default("newest"),
  collectionId: z.string().regex(/^[a-f0-9]{24}$/).nullable().default(null),
  productIds: z.array(z.string().regex(/^[a-f0-9]{24}$/)).max(24).default([]),
  limit: z.number().int().min(2).max(24).default(8),
  columns: z.number().int().min(2).max(5).default(4),
  layout: z.enum(["grid", "carousel"]).default("grid"),
  align: align.default("left"),
  viewAll: linkSchema.default({ label: "View all", href: "/shop" }),
  style,
});

function productSection(type: string, name: string, description: string, preset: Partial<z.input<typeof productSectionSchema>>, icon: string) {
  return def({
    type,
    name,
    description,
    category: "Products",
    icon,
    schemaVersion: 1,
    schema: productSectionSchema,
    defaults: { ...productSectionSchema.parse({}), ...preset },
    fields: [
      ...textFields({ subheading: true, body: true }),
      ...productSourceFields,
      { kind: "segmented", key: "layout", label: "Layout", options: [{ value: "grid", label: "Grid" }, { value: "carousel", label: "Carousel" }] },
      { kind: "number", key: "columns", label: "Columns on desktop", min: 2, max: 5 },
      { kind: "segmented", key: "align", label: "Heading alignment", options: ALIGN_OPTIONS },
      { kind: "link", key: "viewAll", label: "View-all link" },
    ],
    data: (s) => ({ kind: "products", source: s.source, collectionId: s.collectionId, productIds: s.productIds, limit: s.limit }),
  });
}

export const SECTIONS = [
  /* ───────────── Header & navigation ───────────── */
  def({
    type: "header",
    name: "Header",
    description: "Logo, menu, search, account and cart",
    category: "Header & navigation",
    icon: "PanelTop",
    schemaVersion: 1,
    global: true,
    schema: z.object({
      showSearch: z.boolean().default(true),
      showAccount: z.boolean().default(true),
      showWishlist: z.boolean().default(true),
      logoWidth: z.number().int().min(60).max(260).default(120),
      background: colorOrEmpty.default(""),
      textColor: colorOrEmpty.default(""),
      showStoreName: z.boolean().default(true),
    }),
    defaults: { showSearch: true, showAccount: true, showWishlist: true, logoWidth: 120, background: "", textColor: "", showStoreName: true },
    fields: [
      { kind: "toggle", key: "showStoreName", label: "Show store name next to logo" },
      { kind: "number", key: "logoWidth", label: "Logo width (px)", min: 60, max: 260, step: 4 },
      { kind: "toggle", key: "showSearch", label: "Show search" },
      { kind: "toggle", key: "showWishlist", label: "Show wishlist" },
      { kind: "toggle", key: "showAccount", label: "Show account" },
      { kind: "color", key: "background", label: "Background", allowEmpty: true },
      { kind: "color", key: "textColor", label: "Text color", allowEmpty: true },
    ],
  }),
  def({
    type: "footer",
    name: "Footer",
    description: "Menus, contact details, social links and newsletter",
    category: "Header & navigation",
    icon: "PanelBottom",
    schemaVersion: 1,
    global: true,
    schema: z.object({
      about: z.string().max(400).default(""),
      layout: z.enum(["columns", "simple", "centered"]).default("columns"),
      showNewsletter: z.boolean().default(true),
      newsletterHeading: z.string().max(80).default("Stay in the loop"),
      showSocial: z.boolean().default(true),
      showContact: z.boolean().default(true),
      showPolicies: z.boolean().default(true),
      background: colorOrEmpty.default(""),
      textColor: colorOrEmpty.default(""),
      copyright: z.string().max(140).default(""),
    }),
    defaults: { about: "", layout: "columns", showNewsletter: true, newsletterHeading: "Stay in the loop", showSocial: true, showContact: true, showPolicies: true, background: "", textColor: "", copyright: "" },
    fields: [
      { kind: "select", key: "layout", label: "Layout", options: [{ value: "columns", label: "Columns" }, { value: "simple", label: "Simple" }, { value: "centered", label: "Centered" }] },
      { kind: "textarea", key: "about", label: "About text", rows: 3, max: 400 },
      { kind: "toggle", key: "showNewsletter", label: "Show newsletter signup" },
      { kind: "text", key: "newsletterHeading", label: "Newsletter heading", max: 80 },
      { kind: "toggle", key: "showContact", label: "Show contact details" },
      { kind: "toggle", key: "showSocial", label: "Show social links" },
      { kind: "toggle", key: "showPolicies", label: "Show policy links" },
      { kind: "text", key: "copyright", label: "Copyright text", max: 140, help: "Leave empty to use © year + store name" },
      { kind: "color", key: "background", label: "Background", allowEmpty: true },
      { kind: "color", key: "textColor", label: "Text color", allowEmpty: true },
    ],
  }),
  def({
    type: "announcement-bar",
    name: "Announcement bar",
    description: "A slim message strip, e.g. free shipping offers",
    category: "Header & navigation",
    icon: "Megaphone",
    schemaVersion: 1,
    maxPerPage: 1,
    schema: z.object({
      messages: z.array(z.object({ text: z.string().max(120), link: linkSchema.default({ label: "", href: "" }) })).max(5).default([]),
      background: colorOrEmpty.default(""),
      textColor: colorOrEmpty.default(""),
      rotate: z.boolean().default(true),
    }),
    defaults: { messages: [{ text: "Write a short announcement, like your delivery promise", link: { label: "", href: "" } }], background: "", textColor: "", rotate: true },
    fields: [
      { kind: "list", key: "messages", label: "Messages", itemLabel: "Message", max: 5, titleKey: "text", newItem: { text: "New announcement", link: { label: "", href: "" } }, fields: [{ kind: "text", key: "text", label: "Text", max: 120 }, { kind: "link", key: "link", label: "Link (optional)" }] },
      { kind: "toggle", key: "rotate", label: "Rotate messages" },
      { kind: "color", key: "background", label: "Background", allowEmpty: true },
      { kind: "color", key: "textColor", label: "Text color", allowEmpty: true },
    ],
  }),
  def({
    type: "navigation-menu",
    name: "Link menu",
    description: "A row of links or quick categories",
    category: "Header & navigation",
    icon: "Menu",
    schemaVersion: 1,
    schema: z.object({
      heading: heading.default(""),
      links: z.array(linkSchema).max(12).default([]),
      variant: z.enum(["pills", "underline", "buttons"]).default("pills"),
      align: align.default("center"),
      style,
    }),
    defaults: { heading: "", links: [{ label: "Shop all", href: "/shop" }], variant: "pills", align: "center", style: { ...styleSchema.parse({}), paddingTop: "sm", paddingBottom: "sm" } },
    fields: [
      { kind: "text", key: "heading", label: "Heading", max: 140 },
      { kind: "list", key: "links", label: "Links", itemLabel: "Link", max: 12, titleKey: "label", newItem: { label: "New link", href: "/shop" }, fields: [{ kind: "text", key: "label", label: "Label", max: 60 }, { kind: "text", key: "href", label: "URL", max: 500 }] },
      { kind: "segmented", key: "variant", label: "Style", options: [{ value: "pills", label: "Pills" }, { value: "underline", label: "Text" }, { value: "buttons", label: "Buttons" }] },
      { kind: "segmented", key: "align", label: "Alignment", options: ALIGN_OPTIONS },
    ],
  }),

  /* ───────────── Hero ───────────── */
  def({
    type: "hero-banner",
    name: "Hero banner",
    description: "Large image with headline and call to action",
    category: "Hero",
    icon: "Image",
    schemaVersion: 1,
    maxPerPage: 3,
    schema: z.object({
      eyebrow: z.string().max(60).default(""),
      heading: heading.default("Discover our collection"),
      body: body.default(""),
      image: imageSchema.default(emptyImage),
      mobileImage: imageSchema.default(emptyImage),
      primaryButton: linkSchema.default({ label: "Shop now", href: "/shop" }),
      secondaryButton: linkSchema.default({ label: "", href: "" }),
      layout: z.enum(["overlay", "split", "stacked"]).default("overlay"),
      height: z.enum(["sm", "md", "lg", "screen"]).default("lg"),
      align: align.default("center"),
      verticalAlign: z.enum(["top", "center", "bottom"]).default("center"),
      overlayOpacity: z.number().int().min(0).max(90).default(35),
      style,
    }),
    defaults: {
      eyebrow: "New season",
      heading: "Discover our collection",
      body: "Thoughtfully made products, delivered to your door.",
      image: emptyImage,
      mobileImage: emptyImage,
      primaryButton: { label: "Shop now", href: "/shop" },
      secondaryButton: { label: "", href: "" },
      layout: "overlay",
      height: "lg",
      align: "center",
      verticalAlign: "center",
      overlayOpacity: 35,
      style: { ...styleSchema.parse({}), paddingTop: "none", paddingBottom: "none", width: "full" },
    },
    fields: [
      ...textFields({ subheading: true, body: true }),
      { kind: "image", key: "image", label: "Image" },
      { kind: "image", key: "mobileImage", label: "Mobile image (optional)" },
      { kind: "link", key: "primaryButton", label: "Primary button" },
      { kind: "link", key: "secondaryButton", label: "Secondary button" },
      { kind: "segmented", key: "layout", label: "Layout", options: [{ value: "overlay", label: "Overlay" }, { value: "split", label: "Split" }, { value: "stacked", label: "Stacked" }] },
      { kind: "segmented", key: "height", label: "Height", options: [{ value: "sm", label: "S" }, { value: "md", label: "M" }, { value: "lg", label: "L" }, { value: "screen", label: "Full" }] },
      { kind: "segmented", key: "align", label: "Text alignment", options: ALIGN_OPTIONS },
      { kind: "segmented", key: "verticalAlign", label: "Vertical position", options: [{ value: "top", label: "Top" }, { value: "center", label: "Middle" }, { value: "bottom", label: "Bottom" }] },
      { kind: "number", key: "overlayOpacity", label: "Image overlay (%)", min: 0, max: 90, step: 5 },
    ],
  }),
  def({
    type: "hero-slideshow",
    name: "Slideshow",
    description: "Rotating hero slides",
    category: "Hero",
    icon: "GalleryHorizontal",
    schemaVersion: 1,
    maxPerPage: 2,
    schema: z.object({
      slides: z
        .array(z.object({ heading: heading.default(""), body: z.string().max(400).default(""), image: imageSchema.default(emptyImage), button: linkSchema.default({ label: "Shop now", href: "/shop" }), align: align.default("center") }))
        .max(6)
        .default([]),
      autoplay: z.boolean().default(true),
      intervalSeconds: z.number().int().min(3).max(15).default(6),
      height: z.enum(["sm", "md", "lg", "screen"]).default("lg"),
      overlayOpacity: z.number().int().min(0).max(90).default(30),
      style,
    }),
    defaults: {
      slides: [
        { heading: "Your first slide", body: "Add an image and a message", image: emptyImage, button: { label: "Shop now", href: "/shop" }, align: "center" },
        { heading: "Your second slide", body: "Highlight a collection or offer", image: emptyImage, button: { label: "Explore", href: "/shop" }, align: "center" },
      ],
      autoplay: true,
      intervalSeconds: 6,
      height: "lg",
      overlayOpacity: 30,
      style: { ...styleSchema.parse({}), paddingTop: "none", paddingBottom: "none", width: "full" },
    },
    fields: [
      { kind: "list", key: "slides", label: "Slides", itemLabel: "Slide", max: 6, titleKey: "heading", newItem: { heading: "New slide", body: "", image: emptyImage, button: { label: "Shop now", href: "/shop" }, align: "center" }, fields: [{ kind: "text", key: "heading", label: "Heading", max: 140 }, { kind: "textarea", key: "body", label: "Text", rows: 2, max: 400 }, { kind: "image", key: "image", label: "Image" }, { kind: "link", key: "button", label: "Button" }, { kind: "segmented", key: "align", label: "Alignment", options: ALIGN_OPTIONS }] },
      { kind: "toggle", key: "autoplay", label: "Autoplay" },
      { kind: "number", key: "intervalSeconds", label: "Seconds per slide", min: 3, max: 15 },
      { kind: "segmented", key: "height", label: "Height", options: [{ value: "sm", label: "S" }, { value: "md", label: "M" }, { value: "lg", label: "L" }, { value: "screen", label: "Full" }] },
      { kind: "number", key: "overlayOpacity", label: "Image overlay (%)", min: 0, max: 90, step: 5 },
    ],
  }),

  /* ───────────── Products ───────────── */
  productSection("featured-products", "Featured products", "A grid or carousel of products", { heading: "Featured products" }, "LayoutGrid"),
  productSection("best-sellers", "Best sellers", "Your top-selling products", { heading: "Best sellers", source: "best" }, "TrendingUp"),
  productSection("new-arrivals", "New arrivals", "Your newest products", { heading: "New arrivals", source: "newest" }, "Sparkles"),
  productSection("product-carousel", "Product carousel", "Swipeable product row", { heading: "You may also like", layout: "carousel" }, "GalleryHorizontalEnd"),
  def({
    type: "featured-collection",
    name: "Featured collection",
    description: "Spotlight one collection with its products",
    category: "Products",
    icon: "Layers",
    schemaVersion: 1,
    schema: z.object({
      collectionId: z.string().regex(/^[a-f0-9]{24}$/).nullable().default(null),
      heading: heading.default(""),
      body: body.default(""),
      showImage: z.boolean().default(true),
      limit: z.number().int().min(2).max(12).default(4),
      button: linkSchema.default({ label: "Shop the collection", href: "" }),
      style,
    }),
    defaults: { collectionId: null, heading: "", body: "", showImage: true, limit: 4, button: { label: "Shop the collection", href: "" }, style: styleSchema.parse({}) },
    fields: [
      { kind: "collection", key: "collectionId", label: "Collection" },
      { kind: "text", key: "heading", label: "Heading (defaults to collection name)", max: 140 },
      { kind: "textarea", key: "body", label: "Description", rows: 3, max: 2000 },
      { kind: "toggle", key: "showImage", label: "Show collection image" },
      { kind: "number", key: "limit", label: "Products", min: 2, max: 12 },
      { kind: "link", key: "button", label: "Button" },
    ],
    data: (s) => ({ kind: "collection", collectionId: s.collectionId, limit: s.limit }),
  }),
  def({
    type: "category-grid",
    name: "Category grid",
    description: "Image tiles linking to categories",
    category: "Products",
    icon: "Grid2x2",
    schemaVersion: 1,
    schema: z.object({
      heading: heading.default("Shop by category"),
      body: body.default(""),
      categoryIds: z.array(z.string().regex(/^[a-f0-9]{24}$/)).max(12).default([]),
      columns: z.number().int().min(2).max(6).default(4),
      tileStyle: z.enum(["image", "circle", "text"]).default("image"),
      align: align.default("center"),
      style,
    }),
    defaults: { heading: "Shop by category", body: "", categoryIds: [], columns: 4, tileStyle: "image", align: "center", style: styleSchema.parse({}) },
    fields: [
      ...textFields({ body: true }),
      { kind: "category-multi", key: "categoryIds", label: "Categories", help: "Leave empty to show your top-level categories" },
      { kind: "number", key: "columns", label: "Columns on desktop", min: 2, max: 6 },
      { kind: "segmented", key: "tileStyle", label: "Tile style", options: [{ value: "image", label: "Image" }, { value: "circle", label: "Circle" }, { value: "text", label: "Text" }] },
      { kind: "segmented", key: "align", label: "Heading alignment", options: ALIGN_OPTIONS },
    ],
    data: (s) => ({ kind: "categories", categoryIds: s.categoryIds, limit: 12 }),
  }),
  def({
    type: "collection-list",
    name: "Collection list",
    description: "Tiles for your active collections",
    category: "Products",
    icon: "LibraryBig",
    schemaVersion: 1,
    schema: z.object({ heading: heading.default("Collections"), limit: z.number().int().min(2).max(12).default(6), columns: z.number().int().min(2).max(4).default(3), style }),
    defaults: { heading: "Collections", limit: 6, columns: 3, style: styleSchema.parse({}) },
    fields: [{ kind: "text", key: "heading", label: "Heading", max: 140 }, { kind: "number", key: "limit", label: "Collections to show", min: 2, max: 12 }, { kind: "number", key: "columns", label: "Columns", min: 2, max: 4 }],
    data: (s) => ({ kind: "collections", limit: s.limit }),
  }),

  /* ───────────── Content ───────────── */
  def({
    type: "rich-text",
    name: "Rich text",
    description: "Headings and formatted paragraphs",
    category: "Content",
    icon: "Type",
    schemaVersion: 1,
    schema: z.object({ eyebrow: z.string().max(60).default(""), heading: heading.default(""), html: z.string().max(50000).default(""), align: align.default("left"), button: linkSchema.default({ label: "", href: "" }), style }),
    defaults: { eyebrow: "", heading: "Tell your story", html: "<p>Use this section to share information about your brand, products or policies.</p>", align: "left", button: { label: "", href: "" }, style: { ...styleSchema.parse({}), width: "narrow" } },
    fields: [{ kind: "text", key: "eyebrow", label: "Eyebrow text", max: 60 }, { kind: "text", key: "heading", label: "Heading", max: 140 }, { kind: "richtext", key: "html", label: "Content" }, { kind: "segmented", key: "align", label: "Alignment", options: ALIGN_OPTIONS }, { kind: "link", key: "button", label: "Button" }],
  }),
  def({
    type: "split-image-text",
    name: "Image with text",
    description: "Image beside a heading, text and button",
    category: "Content",
    icon: "Columns2",
    schemaVersion: 1,
    schema: z.object({
      eyebrow: z.string().max(60).default(""),
      heading: heading.default(""),
      body: body.default(""),
      image: imageSchema.default(emptyImage),
      imagePosition: z.enum(["left", "right"]).default("left"),
      imageRatio: z.enum(["square", "portrait", "landscape"]).default("portrait"),
      button: linkSchema.default({ label: "", href: "" }),
      style,
    }),
    defaults: { eyebrow: "", heading: "Made with care", body: "Describe what makes your products special.", image: emptyImage, imagePosition: "left", imageRatio: "portrait", button: { label: "Learn more", href: "/pages/about" }, style: styleSchema.parse({}) },
    fields: [...textFields({ subheading: true, body: true }), { kind: "image", key: "image", label: "Image" }, { kind: "segmented", key: "imagePosition", label: "Image position", options: [{ value: "left", label: "Left" }, { value: "right", label: "Right" }] }, { kind: "segmented", key: "imageRatio", label: "Image shape", options: [{ value: "square", label: "Square" }, { value: "portrait", label: "Portrait" }, { value: "landscape", label: "Wide" }] }, { kind: "link", key: "button", label: "Button" }],
  }),
  def({
    type: "brand-story",
    name: "Brand story",
    description: "A large statement about your brand",
    category: "Content",
    icon: "Quote",
    schemaVersion: 1,
    schema: z.object({ eyebrow: z.string().max(60).default(""), statement: z.string().max(600).default(""), attribution: z.string().max(80).default(""), image: imageSchema.default(emptyImage), button: linkSchema.default({ label: "", href: "" }), style }),
    defaults: { eyebrow: "Our story", statement: "Write a short statement about why your brand exists.", attribution: "", image: emptyImage, button: { label: "", href: "" }, style: { ...styleSchema.parse({}), paddingTop: "xl", paddingBottom: "xl" } },
    fields: [{ kind: "text", key: "eyebrow", label: "Eyebrow text", max: 60 }, { kind: "textarea", key: "statement", label: "Statement", rows: 4, max: 600 }, { kind: "text", key: "attribution", label: "Attribution", max: 80 }, { kind: "image", key: "image", label: "Background image (optional)" }, { kind: "link", key: "button", label: "Button" }],
  }),
  def({
    type: "promo-banner",
    name: "Promotional banner",
    description: "Highlight an offer or campaign",
    category: "Content",
    icon: "BadgePercent",
    schemaVersion: 1,
    schema: z.object({ eyebrow: z.string().max(60).default(""), heading: heading.default(""), body: body.default(""), button: linkSchema.default({ label: "Shop the offer", href: "/shop" }), image: imageSchema.default(emptyImage), variant: z.enum(["solid", "image", "outline"]).default("solid"), align: align.default("center"), style }),
    defaults: { eyebrow: "Limited time", heading: "Describe your offer", body: "", button: { label: "Shop the offer", href: "/shop" }, image: emptyImage, variant: "solid", align: "center", style: styleSchema.parse({}) },
    fields: [...textFields({ subheading: true, body: true }), { kind: "link", key: "button", label: "Button" }, { kind: "segmented", key: "variant", label: "Style", options: [{ value: "solid", label: "Solid" }, { value: "image", label: "Image" }, { value: "outline", label: "Outline" }] }, { kind: "image", key: "image", label: "Image (image style)" }, { kind: "segmented", key: "align", label: "Alignment", options: ALIGN_OPTIONS }],
  }),
  def({
    type: "image-overlay",
    name: "Image with text overlay",
    description: "Full-width image with overlaid message",
    category: "Content",
    icon: "ImagePlay",
    schemaVersion: 1,
    schema: z.object({ heading: heading.default(""), body: body.default(""), image: imageSchema.default(emptyImage), button: linkSchema.default({ label: "", href: "" }), position: z.enum(["top-left", "center", "bottom-left", "bottom-right"]).default("bottom-left"), height: z.enum(["sm", "md", "lg"]).default("md"), overlayOpacity: z.number().int().min(0).max(90).default(30), style }),
    defaults: { heading: "A headline over an image", body: "", image: emptyImage, button: { label: "Explore", href: "/shop" }, position: "bottom-left", height: "md", overlayOpacity: 30, style: styleSchema.parse({}) },
    fields: [...textFields({ body: true }), { kind: "image", key: "image", label: "Image" }, { kind: "link", key: "button", label: "Button" }, { kind: "select", key: "position", label: "Text position", options: [{ value: "top-left", label: "Top left" }, { value: "center", label: "Center" }, { value: "bottom-left", label: "Bottom left" }, { value: "bottom-right", label: "Bottom right" }] }, { kind: "segmented", key: "height", label: "Height", options: [{ value: "sm", label: "S" }, { value: "md", label: "M" }, { value: "lg", label: "L" }] }, { kind: "number", key: "overlayOpacity", label: "Overlay (%)", min: 0, max: 90, step: 5 }],
  }),
  def({
    type: "benefits",
    name: "Store benefits",
    description: "Icons with short promises (shipping, returns…)",
    category: "Content",
    icon: "ShieldCheck",
    schemaVersion: 1,
    schema: z.object({
      heading: heading.default(""),
      items: z.array(z.object({ icon: z.enum(["truck", "refresh", "shield", "wallet", "gift", "star", "leaf", "clock", "phone", "award"]), title: z.string().max(60), text: z.string().max(160).default("") })).max(6).default([]),
      layout: z.enum(["row", "cards"]).default("row"),
      style,
    }),
    defaults: { heading: "", items: [{ icon: "truck", title: "Fast delivery", text: "Describe your delivery promise" }, { icon: "wallet", title: "Cash on delivery", text: "Pay when your order arrives" }, { icon: "shield", title: "Secure shopping", text: "Your details are protected" }], layout: "row", style: { ...styleSchema.parse({}), paddingTop: "md", paddingBottom: "md" } },
    fields: [{ kind: "text", key: "heading", label: "Heading", max: 140 }, { kind: "list", key: "items", label: "Benefits", itemLabel: "Benefit", max: 6, titleKey: "title", newItem: { icon: "star", title: "New benefit", text: "" }, fields: [{ kind: "select", key: "icon", label: "Icon", options: ["truck", "refresh", "shield", "wallet", "gift", "star", "leaf", "clock", "phone", "award"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })) }, { kind: "text", key: "title", label: "Title", max: 60 }, { kind: "textarea", key: "text", label: "Text", rows: 2, max: 160 }] }, { kind: "segmented", key: "layout", label: "Layout", options: [{ value: "row", label: "Row" }, { value: "cards", label: "Cards" }] }],
  }),
  def({
    type: "testimonials",
    name: "Testimonials",
    description: "Genuine quotes from your customers",
    category: "Engagement",
    icon: "MessageSquareQuote",
    schemaVersion: 1,
    schema: z.object({ heading: heading.default("What our customers say"), items: z.array(z.object({ quote: z.string().max(500), name: z.string().max(80), detail: z.string().max(80).default(""), rating: z.number().int().min(0).max(5).default(5) })).max(12).default([]), style }),
    defaults: { heading: "What our customers say", items: [], style: styleSchema.parse({}) },
    fields: [{ kind: "text", key: "heading", label: "Heading", max: 140 }, { kind: "list", key: "items", label: "Testimonials", itemLabel: "Testimonial", max: 12, titleKey: "name", newItem: { quote: "", name: "", detail: "", rating: 5 }, fields: [{ kind: "textarea", key: "quote", label: "Quote", rows: 3, max: 500 }, { kind: "text", key: "name", label: "Customer name", max: 80 }, { kind: "text", key: "detail", label: "Detail (e.g. city)", max: 80 }, { kind: "number", key: "rating", label: "Rating (0 hides stars)", min: 0, max: 5 }] }],
  }),
  def({
    type: "faq",
    name: "FAQ",
    description: "Questions and answers in an accordion",
    category: "Content",
    icon: "CircleQuestionMark",
    schemaVersion: 1,
    schema: z.object({ heading: heading.default("Frequently asked questions"), body: body.default(""), items: z.array(z.object({ question: z.string().max(200), answer: z.string().max(2000) })).max(30).default([]), style }),
    defaults: { heading: "Frequently asked questions", body: "", items: [{ question: "Do you offer cash on delivery?", answer: "Edit this answer to describe your COD availability." }], style: { ...styleSchema.parse({}), width: "narrow" } },
    fields: [{ kind: "text", key: "heading", label: "Heading", max: 140 }, { kind: "textarea", key: "body", label: "Intro", rows: 2, max: 2000 }, { kind: "list", key: "items", label: "Questions", itemLabel: "Question", max: 30, titleKey: "question", newItem: { question: "New question", answer: "" }, fields: [{ kind: "text", key: "question", label: "Question", max: 200 }, { kind: "textarea", key: "answer", label: "Answer", rows: 4, max: 2000 }] }],
  }),

  /* ───────────── Media ───────────── */
  def({
    type: "image-gallery",
    name: "Image gallery",
    description: "A grid of images with optional links",
    category: "Media",
    icon: "Images",
    schemaVersion: 1,
    schema: z.object({ heading: heading.default(""), images: z.array(z.object({ image: imageSchema, link: z.string().max(500).default(""), caption: z.string().max(80).default("") })).max(12).default([]), columns: z.number().int().min(2).max(6).default(3), gap: z.enum(["none", "sm", "md"]).default("sm"), ratio: z.enum(["square", "portrait", "landscape"]).default("square"), style }),
    defaults: { heading: "", images: [], columns: 3, gap: "sm", ratio: "square", style: styleSchema.parse({}) },
    fields: [{ kind: "text", key: "heading", label: "Heading", max: 140 }, { kind: "list", key: "images", label: "Images", itemLabel: "Image", max: 12, titleKey: "caption", newItem: { image: emptyImage, link: "", caption: "" }, fields: [{ kind: "image", key: "image", label: "Image" }, { kind: "text", key: "caption", label: "Caption", max: 80 }, { kind: "text", key: "link", label: "Link", max: 500 }] }, { kind: "number", key: "columns", label: "Columns", min: 2, max: 6 }, { kind: "segmented", key: "gap", label: "Spacing", options: [{ value: "none", label: "None" }, { value: "sm", label: "S" }, { value: "md", label: "M" }] }, { kind: "segmented", key: "ratio", label: "Shape", options: [{ value: "square", label: "Square" }, { value: "portrait", label: "Portrait" }, { value: "landscape", label: "Wide" }] }],
  }),
  def({
    type: "video",
    name: "Video",
    description: "YouTube, Vimeo or uploaded video",
    category: "Media",
    icon: "Clapperboard",
    schemaVersion: 1,
    schema: z.object({ heading: heading.default(""), body: body.default(""), url: z.string().max(500).default(""), aspect: z.enum(["16/9", "4/3", "1/1", "9/16"]).default("16/9"), style }),
    defaults: { heading: "", body: "", url: "", aspect: "16/9", style: styleSchema.parse({}) },
    fields: [...textFields({ body: true }), { kind: "video", key: "url", label: "Video URL", help: "YouTube, Vimeo, or a Cloudinary video link" }, { kind: "segmented", key: "aspect", label: "Aspect ratio", options: [{ value: "16/9", label: "16:9" }, { value: "4/3", label: "4:3" }, { value: "1/1", label: "1:1" }, { value: "9/16", label: "9:16" }] }],
  }),

  /* ───────────── Engagement ───────────── */
  def({
    type: "countdown",
    name: "Countdown banner",
    description: "Counts down to a real deadline you set",
    category: "Engagement",
    icon: "Timer",
    schemaVersion: 1,
    schema: z.object({ heading: heading.default(""), body: body.default(""), endsAt: z.string().max(40).default(""), button: linkSchema.default({ label: "", href: "" }), expiredText: z.string().max(140).default("This offer has ended"), hideWhenExpired: z.boolean().default(true), style }),
    defaults: { heading: "Sale ends soon", body: "", endsAt: "", button: { label: "Shop the sale", href: "/shop" }, expiredText: "This offer has ended", hideWhenExpired: true, style: styleSchema.parse({}) },
    fields: [...textFields({ body: true }), { kind: "datetime", key: "endsAt", label: "Ends at", help: "The countdown is hidden until a date is set" }, { kind: "link", key: "button", label: "Button" }, { kind: "toggle", key: "hideWhenExpired", label: "Hide after the deadline" }, { kind: "text", key: "expiredText", label: "Text after deadline", max: 140 }],
  }),
  def({
    type: "newsletter",
    name: "Newsletter signup",
    description: "Collect email subscribers",
    category: "Engagement",
    icon: "Mail",
    schemaVersion: 1,
    schema: z.object({ heading: heading.default("Join our newsletter"), body: body.default(""), buttonLabel: z.string().max(30).default("Subscribe"), successMessage: z.string().max(140).default("Thanks for subscribing!"), style }),
    defaults: { heading: "Join our newsletter", body: "Be the first to hear about new arrivals and offers.", buttonLabel: "Subscribe", successMessage: "Thanks for subscribing!", style: styleSchema.parse({}) },
    fields: [...textFields({ body: true }), { kind: "text", key: "buttonLabel", label: "Button label", max: 30 }, { kind: "text", key: "successMessage", label: "Success message", max: 140 }],
  }),
  def({
    type: "contact-form",
    name: "Contact form",
    description: "Lets customers send you a message",
    category: "Engagement",
    icon: "MessageSquare",
    schemaVersion: 1,
    maxPerPage: 1,
    schema: z.object({ heading: heading.default("Get in touch"), body: body.default(""), showContactDetails: z.boolean().default(true), successMessage: z.string().max(140).default("Thanks! We'll get back to you soon."), style }),
    defaults: { heading: "Get in touch", body: "Have a question? Send us a message.", showContactDetails: true, successMessage: "Thanks! We'll get back to you soon.", style: { ...styleSchema.parse({}), width: "narrow" } },
    fields: [...textFields({ body: true }), { kind: "toggle", key: "showContactDetails", label: "Show store contact details" }, { kind: "text", key: "successMessage", label: "Success message", max: 140 }],
  }),
  def({
    type: "social-links",
    name: "Social links",
    description: "Links to your social profiles",
    category: "Engagement",
    icon: "Share2",
    schemaVersion: 1,
    schema: z.object({ heading: heading.default("Follow us"), align: align.default("center"), style }),
    defaults: { heading: "Follow us", align: "center", style: { ...styleSchema.parse({}), paddingTop: "md", paddingBottom: "md" } },
    fields: [{ kind: "text", key: "heading", label: "Heading", max: 140, help: "Profiles come from Settings → Social media" }, { kind: "segmented", key: "align", label: "Alignment", options: ALIGN_OPTIONS }],
  }),
  def({
    type: "whatsapp-button",
    name: "WhatsApp button",
    description: "Floating chat button using your WhatsApp number",
    category: "Engagement",
    icon: "MessageCircle",
    schemaVersion: 1,
    maxPerPage: 1,
    schema: z.object({ message: z.string().max(200).default("Hi! I have a question about your products."), position: z.enum(["left", "right"]).default("right"), label: z.string().max(30).default("Chat with us") }),
    defaults: { message: "Hi! I have a question about your products.", position: "right", label: "Chat with us" },
    fields: [{ kind: "textarea", key: "message", label: "Pre-filled message", rows: 2, max: 200, help: "Number comes from Settings → Business" }, { kind: "text", key: "label", label: "Label", max: 30 }, { kind: "segmented", key: "position", label: "Position", options: [{ value: "left", label: "Left" }, { value: "right", label: "Right" }] }],
  }),

  /* ───────────── Layout ───────────── */
  def({
    type: "spacer",
    name: "Spacer",
    description: "Vertical breathing room",
    category: "Layout",
    icon: "MoveVertical",
    schemaVersion: 1,
    schema: z.object({ height: z.number().int().min(8).max(240).default(48), mobileHeight: z.number().int().min(0).max(240).default(32), background: colorOrEmpty.default("") }),
    defaults: { height: 48, mobileHeight: 32, background: "" },
    fields: [{ kind: "number", key: "height", label: "Height (desktop, px)", min: 8, max: 240, step: 4 }, { kind: "number", key: "mobileHeight", label: "Height (mobile, px)", min: 0, max: 240, step: 4 }, { kind: "color", key: "background", label: "Background", allowEmpty: true }],
  }),
  def({
    type: "divider",
    name: "Divider",
    description: "A horizontal line",
    category: "Layout",
    icon: "Minus",
    schemaVersion: 1,
    schema: z.object({ thickness: z.number().int().min(1).max(8).default(1), color: colorOrEmpty.default(""), width: z.enum(["narrow", "default", "full"]).default("default"), spacing: z.enum(["sm", "md", "lg"]).default("md") }),
    defaults: { thickness: 1, color: "", width: "default", spacing: "md" },
    fields: [{ kind: "number", key: "thickness", label: "Thickness (px)", min: 1, max: 8 }, { kind: "color", key: "color", label: "Color", allowEmpty: true }, { kind: "segmented", key: "width", label: "Width", options: [{ value: "narrow", label: "Narrow" }, { value: "default", label: "Default" }, { value: "full", label: "Full" }] }, { kind: "segmented", key: "spacing", label: "Spacing", options: [{ value: "sm", label: "S" }, { value: "md", label: "M" }, { value: "lg", label: "L" }] }],
  }),
] as const satisfies readonly SectionDefinition[];

export type SectionType = (typeof SECTIONS)[number]["type"];

const BY_TYPE = new Map<string, SectionDefinition>(SECTIONS.map((s) => [s.type, s as SectionDefinition]));

export function getSection(type: string): SectionDefinition | undefined {
  return BY_TYPE.get(type);
}

export function addableSections(): SectionDefinition[] {
  return (SECTIONS as readonly SectionDefinition[]).filter((s) => !s.global);
}

/** Common style fields rendered by the editor for any section whose schema has `style`. */
export const STYLE_FIELDS: FieldDef[] = [
  { kind: "color", key: "style.background", label: "Background", allowEmpty: true },
  { kind: "color", key: "style.textColor", label: "Text color", allowEmpty: true },
  { kind: "segmented", key: "style.paddingTop", label: "Space above", options: ["none", "sm", "md", "lg", "xl"].map((v) => ({ value: v, label: v === "none" ? "0" : v.toUpperCase() })) },
  { kind: "segmented", key: "style.paddingBottom", label: "Space below", options: ["none", "sm", "md", "lg", "xl"].map((v) => ({ value: v, label: v === "none" ? "0" : v.toUpperCase() })) },
  { kind: "segmented", key: "style.width", label: "Width", options: [{ value: "narrow", label: "Narrow" }, { value: "default", label: "Default" }, { value: "full", label: "Full" }] },
  { kind: "select", key: "style.animation", label: "Entrance animation", options: [{ value: "none", label: "None" }, { value: "fade", label: "Fade in" }, { value: "slide-up", label: "Slide up" }, { value: "zoom", label: "Zoom" }] },
  { kind: "toggle", key: "style.hideOnMobile", label: "Hide on mobile" },
  { kind: "toggle", key: "style.hideOnDesktop", label: "Hide on desktop" },
];
