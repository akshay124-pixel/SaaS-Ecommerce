import "server-only";
import { CROSS } from "@/lib/db/tenant-plugin";
import { Types, type PipelineStage } from "mongoose";
import { connectDb } from "@/lib/db/connect";
import { cached, platformKey, tenantKey, cache } from "@/lib/cache";
import type { SiteKey } from "@/lib/tenancy/hostname";
import { Store, StoreSettings, DomainMapping, PublishedVersion, SiteDraft, Product, ProductVariant, Category, Collection, Review, Subscription } from "@/models";
import { getSection, type DataNeed } from "@/features/builder/sections";
import type { SiteContent, SectionInstance } from "@/features/builder/site-schema";
import { effectiveStatus, storefrontOpen } from "@/features/subscriptions/entitlements";
import type { SubscriptionStatus, StoreStatus } from "@/models/platform";
import { collectionProductFilter } from "./catalog.service";
import { escapeRegex } from "./media.service";

/* ───────────── Store resolution ───────────── */

export type PublicStore = {
  id: string;
  name: string;
  slug: string;
  status: StoreStatus;
  open: boolean; // published + subscription allows trading
  logoUrl: string | null;
  faviconUrl: string | null;
  description: string;
  currency: string;
  timezone: string;
  activeVersionId: string | null;
  primaryDomain: string | null;
  contact: { email: string; phone: string; whatsapp: string; address: string };
  social: { instagram: string; facebook: string; youtube: string; x: string };
  checkout: { guestCheckout: boolean; orderNotes: boolean; codEnabled: boolean };
  reviewsEnabled: boolean;
  returns: { enabled: boolean; windowDays: number };
  cancelUntil: "PLACED" | "CONFIRMED" | "PROCESSING" | "NEVER";
  seo: { title: string; description: string };
};

const SITE_TTL = 60;

async function storeIdForKey(key: SiteKey): Promise<string | null> {
  const cacheKey = platformKey("site", key.mode === "custom" ? `h:${key.host}` : `s:${key.slug}`);
  const hit = await cache().get(cacheKey);
  if (hit) return hit === "-" ? null : hit;
  await connectDb();
  let id: string | null = null;
  if (key.mode === "custom") {
    // Only exact, VERIFIED mappings resolve (prevents spoofing/takeover via unverified claims).
    const m = await DomainMapping.findOne({ hostname: key.host, status: "VERIFIED" }).setOptions(CROSS).select("storeId").lean();
    id = m ? String(m.storeId) : null;
  } else {
    const s = await Store.findOne({ slug: key.slug }).select("_id").lean();
    id = s ? String(s._id) : null;
  }
  await cache().set(cacheKey, id ?? "-", id ? SITE_TTL * 5 : 30);
  return id;
}

export async function forgetSiteKey(keys: { slug?: string; host?: string }) {
  if (keys.slug) await cache().del(platformKey("site", `s:${keys.slug}`));
  if (keys.host) await cache().del(platformKey("site", `h:${keys.host}`));
}

export async function loadPublicStore(storeId: string): Promise<PublicStore | null> {
  return cached(tenantKey(storeId, "public-store"), SITE_TTL, async () => {
    await connectDb();
    const sid = new Types.ObjectId(storeId);
    const [s, settings, sub, domain] = await Promise.all([
      Store.findById(sid).lean(),
      StoreSettings.findOne({ storeId: sid }).lean(),
      Subscription.findOne({ storeId: sid }).lean(),
      DomainMapping.findOne({ storeId: sid, status: "VERIFIED", isPrimary: true }).select("hostname").lean(),
    ]);
    if (!s) return null;
    const subStatus: SubscriptionStatus = sub ? effectiveStatus({ status: sub.status as SubscriptionStatus, trialEndsAt: sub.trialEndsAt ?? null, currentPeriodEnd: sub.currentPeriodEnd ?? null, graceEndsAt: sub.graceEndsAt ?? null }) : "EXPIRED";
    const a = settings?.business?.address;
    return {
      id: storeId,
      name: s.name,
      slug: s.slug,
      status: s.status,
      open: s.status === "PUBLISHED" && storefrontOpen(subStatus),
      logoUrl: s.logo?.url ?? null,
      faviconUrl: s.favicon?.url ?? null,
      description: s.description ?? "",
      currency: s.currency,
      timezone: s.timezone,
      activeVersionId: s.activeVersionId ? String(s.activeVersionId) : null,
      primaryDomain: domain?.hostname ?? null,
      contact: {
        email: settings?.business?.supportEmail || s.email,
        phone: settings?.business?.supportPhone || s.phone,
        whatsapp: settings?.business?.whatsapp ?? "",
        address: a ? [a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(", ") : "",
      },
      social: { instagram: settings?.social?.instagram ?? "", facebook: settings?.social?.facebook ?? "", youtube: settings?.social?.youtube ?? "", x: settings?.social?.x ?? "" },
      checkout: { guestCheckout: settings?.checkout?.guestCheckout ?? true, orderNotes: settings?.checkout?.orderNotes ?? true, codEnabled: settings?.cod?.enabled ?? true },
      reviewsEnabled: settings?.reviews?.enabled ?? true,
      returns: { enabled: settings?.returns?.enabled ?? false, windowDays: settings?.returns?.windowDays ?? 7 },
      cancelUntil: (settings?.cancellation?.customerCanCancelUntil ?? "CONFIRMED") as PublicStore["cancelUntil"],
      seo: { title: settings?.seo?.title ?? "", description: settings?.seo?.description ?? "" },
    } satisfies PublicStore;
  });
}

export async function resolveStore(key: SiteKey): Promise<PublicStore | null> {
  const id = await storeIdForKey(key);
  return id ? loadPublicStore(id) : null;
}

/** Live content = the immutable active PublishedVersion (cached long; ids never change content). */
export async function loadPublishedContent(store: PublicStore): Promise<SiteContent | null> {
  if (!store.activeVersionId) return null;
  return cached(tenantKey(store.id, "version", store.activeVersionId), 3600, async () => {
    const v = await PublishedVersion.findOne({ _id: new Types.ObjectId(store.activeVersionId!), storeId: new Types.ObjectId(store.id) }).lean();
    return (v?.snapshot as SiteContent) ?? null;
  });
}

/** Draft content for authorized preview only (never cached publicly). */
export async function loadDraftContent(storeId: string): Promise<SiteContent | null> {
  const d = await SiteDraft.findOne({ storeId: new Types.ObjectId(storeId) }).lean();
  if (!d) return null;
  return { themeId: d.themeId, themeSettings: d.themeSettings ?? {}, globals: d.globals ?? { header: {}, footer: {} }, navigation: d.navigation ?? { header: [], footer: [] }, pages: (d.pages ?? []) as SiteContent["pages"] };
}

/* ───────────── Product cards & section data ───────────── */

export type ProductCard = {
  id: string;
  slug: string;
  name: string;
  vendor: string;
  image: string | null;
  imageAlt: string;
  image2: string | null;
  price: number;
  priceMax: number;
  mrp: number;
  available: boolean;
  ratingAvg: number;
  ratingCount: number;
  singleVariantId: string | null;
};

const CARD_FIELDS = "name slug vendor images priceMin priceMax mrpMax totalAvailable ratingAvg ratingCount variantCount";

type CardSource = { _id: unknown; name: string; slug: string; vendor?: string | null; images?: { url: string; alt?: string | null }[] | null; priceMin: number; priceMax: number; mrpMax: number; totalAvailable: number; ratingAvg?: number | null; ratingCount?: number | null; variantCount?: number | null };

async function toCards(storeId: Types.ObjectId, docs: CardSource[]): Promise<ProductCard[]> {
  const singles = docs.filter((d) => d.variantCount === 1).map((d) => d._id as Types.ObjectId);
  const variants = singles.length ? await ProductVariant.find({ storeId, productId: { $in: singles }, active: true }).select("productId").lean() : [];
  const single = new Map(variants.map((v) => [String(v.productId), String(v._id)]));
  return docs.map((d) => ({
    id: String(d._id),
    slug: d.slug,
    name: d.name,
    vendor: d.vendor ?? "",
    image: d.images?.[0]?.url ?? null,
    imageAlt: d.images?.[0]?.alt || d.name,
    image2: d.images?.[1]?.url ?? null,
    price: d.priceMin,
    priceMax: d.priceMax,
    mrp: d.mrpMax,
    available: d.totalAvailable > 0,
    ratingAvg: d.ratingAvg ?? 0,
    ratingCount: d.ratingCount ?? 0,
    singleVariantId: single.get(String(d._id)) ?? null,
  }));
}

export type CategoryTile = { id: string; name: string; slug: string; image: string | null };
export type CollectionTile = { id: string; name: string; slug: string; image: string | null; description: string };
export type SectionData =
  | { kind: "products"; products: ProductCard[] }
  | { kind: "collection"; collection: CollectionTile | null; products: ProductCard[] }
  | { kind: "categories"; categories: CategoryTile[] }
  | { kind: "collections"; collections: CollectionTile[] };

async function resolveNeed(storeId: Types.ObjectId, need: DataNeed): Promise<SectionData> {
  const base = { storeId, status: "ACTIVE" };
  if (need.kind === "products") {
    let docs: CardSource[] = [];
    if (need.source === "manual") {
      const ids = (need.productIds ?? []).filter((x) => /^[a-f0-9]{24}$/.test(x)).map((x) => new Types.ObjectId(x));
      const found = ids.length ? await Product.find({ ...base, _id: { $in: ids } }).select(CARD_FIELDS).lean() : [];
      const byId = new Map(found.map((f) => [String(f._id), f]));
      docs = ids.map((i) => byId.get(String(i))).filter(Boolean) as CardSource[];
    } else if (need.source === "collection") {
      const col = need.collectionId && /^[a-f0-9]{24}$/.test(need.collectionId) ? await Collection.findOne({ _id: new Types.ObjectId(need.collectionId), storeId, active: true }).lean() : null;
      docs = col ? await Product.find(collectionProductFilter(col, storeId)).sort({ publishedAt: -1 }).limit(need.limit).select(CARD_FIELDS).lean() : [];
    } else {
      const sort: Record<string, 1 | -1> = need.source === "best" ? { salesCount: -1, publishedAt: -1 } : { publishedAt: -1, _id: -1 };
      const filter = need.source === "sale" ? { ...base, $expr: { $gt: ["$mrpMax", "$priceMin"] } } : base;
      docs = await Product.find(filter).sort(sort).limit(need.limit).select(CARD_FIELDS).lean();
    }
    return { kind: "products", products: await toCards(storeId, docs.slice(0, need.limit)) };
  }
  if (need.kind === "collection") {
    const col = need.collectionId && /^[a-f0-9]{24}$/.test(need.collectionId) ? await Collection.findOne({ _id: new Types.ObjectId(need.collectionId), storeId, active: true }).lean() : null;
    if (!col) return { kind: "collection", collection: null, products: [] };
    const docs = await Product.find(collectionProductFilter(col, storeId)).sort({ publishedAt: -1 }).limit(need.limit).select(CARD_FIELDS).lean();
    return { kind: "collection", collection: { id: String(col._id), name: col.name, slug: col.slug, image: col.image?.url ?? null, description: col.description }, products: await toCards(storeId, docs) };
  }
  if (need.kind === "categories") {
    const ids = need.categoryIds.filter((x) => /^[a-f0-9]{24}$/.test(x)).map((x) => new Types.ObjectId(x));
    const cats = ids.length ? await Category.find({ storeId, active: true, _id: { $in: ids } }).lean() : await Category.find({ storeId, active: true, parentId: null }).sort({ sortOrder: 1, name: 1 }).limit(need.limit).lean();
    const ordered = ids.length ? ids.map((i) => cats.find((c) => String(c._id) === String(i))).filter(Boolean) : cats;
    return { kind: "categories", categories: (ordered as typeof cats).map((c) => ({ id: String(c._id), name: c.name, slug: c.slug, image: c.image?.url ?? null })) };
  }
  const cols = await Collection.find({ storeId, active: true }).sort({ featured: -1, sortOrder: 1 }).limit(need.limit).lean();
  return { kind: "collections", collections: cols.map((c) => ({ id: String(c._id), name: c.name, slug: c.slug, image: c.image?.url ?? null, description: c.description })) };
}

/** Resolves server data for all data-driven sections on a page (bounded parallel queries). */
export async function resolveSectionData(storeId: string, sections: SectionInstance[]): Promise<Record<string, SectionData>> {
  const sid = new Types.ObjectId(storeId);
  const out: Record<string, SectionData> = {};
  await Promise.all(
    sections.slice(0, 40).map(async (s) => {
      const def = getSection(s.type);
      if (!def?.data || !s.enabled) return;
      const parsed = def.schema.safeParse(s.settings);
      if (!parsed.success) return;
      const need = def.data(parsed.data);
      if (need) out[s.id] = await resolveNeed(sid, need);
    }),
  );
  return out;
}

export async function cachedSectionData(storeId: string, cacheScope: string, sections: SectionInstance[]) {
  return cached(tenantKey(storeId, "secdata", cacheScope), 120, () => resolveSectionData(storeId, sections));
}

/* ───────────── Catalogue browsing ───────────── */

export type ListingQuery = {
  q?: string;
  category?: string;
  collection?: string;
  sort?: string;
  page?: number;
  min?: number;
  max?: number;
  inStock?: boolean;
  options?: Record<string, string[]>;
};

export type Facet = { name: string; values: { value: string; count: number }[] };

export async function listCatalog(storeId: string, query: ListingQuery) {
  const sid = new Types.ObjectId(storeId);
  const limit = 24;
  const page = Math.min(Math.max(1, query.page ?? 1), 200);
  const base: Record<string, unknown> = { storeId: sid, status: "ACTIVE" };
  let category: CategoryTile & { description: string; children: CategoryTile[] } | null = null;
  let collection: (CollectionTile & { seo?: { title?: string; description?: string } }) | null = null;

  if (query.category) {
    const c = await Category.findOne({ storeId: sid, slug: query.category, active: true }).lean();
    if (!c) return null;
    const children = await Category.find({ storeId: sid, parentId: c._id, active: true }).sort({ sortOrder: 1 }).lean();
    base.categoryId = { $in: [c._id, ...children.map((x) => x._id)] };
    category = { id: String(c._id), name: c.name, slug: c.slug, image: c.image?.url ?? null, description: c.description, children: children.map((x) => ({ id: String(x._id), name: x.name, slug: x.slug, image: x.image?.url ?? null })) };
  }
  if (query.collection) {
    const col = await Collection.findOne({ storeId: sid, slug: query.collection, active: true }).lean();
    if (!col) return null;
    Object.assign(base, collectionProductFilter(col, sid));
    collection = { id: String(col._id), name: col.name, slug: col.slug, image: col.image?.url ?? null, description: col.description, seo: col.seo ?? undefined };
  }
  const q = query.q?.trim().slice(0, 100);
  if (q) base.$text = { $search: q };

  const filter: Record<string, unknown> = { ...base };
  const and: Record<string, unknown>[] = [];
  if (query.min !== undefined && query.min > 0) and.push({ priceMin: { $gte: query.min } });
  if (query.max !== undefined && query.max > 0) and.push({ priceMin: { $lte: query.max } });
  if (query.inStock) and.push({ totalAvailable: { $gt: 0 } });
  for (const [name, values] of Object.entries(query.options ?? {}).slice(0, 5)) {
    if (values.length) and.push({ options: { $elemMatch: { name, values: { $in: values.slice(0, 20) } } } });
  }
  if (and.length) filter.$and = and;

  const sorts: Record<string, Record<string, 1 | -1 | { $meta: "textScore" }>> = {
    featured: q ? { score: { $meta: "textScore" } } : { salesCount: -1, publishedAt: -1 },
    newest: { publishedAt: -1, _id: -1 },
    price_asc: { priceMin: 1, _id: 1 },
    price_desc: { priceMin: -1, _id: 1 },
    best: { salesCount: -1, _id: 1 },
    rating: { ratingAvg: -1, ratingCount: -1 },
  };
  const sort = sorts[query.sort ?? "featured"] ?? sorts.featured;
  const projection = q ? { score: { $meta: "textScore" } } : {};

  const facetPipeline: PipelineStage[] = [
    { $match: base },
    { $unwind: "$options" },
    { $unwind: "$options.values" },
    { $group: { _id: { name: "$options.name", value: "$options.values" }, count: { $sum: 1 } } },
    { $sort: { "_id.name": 1, count: -1 } },
    { $limit: 300 },
  ];
  const priceAgg: PipelineStage[] = [{ $match: base }, { $group: { _id: null, min: { $min: "$priceMin" }, max: { $max: "$priceMin" } } }];

  const [docs, total, facetRows, priceRange] = await Promise.all([
    Product.find(filter, projection).sort(sort as Record<string, 1 | -1>).skip((page - 1) * limit).limit(limit).select(CARD_FIELDS).lean(),
    Product.countDocuments(filter),
    Product.aggregate<{ _id: { name: string; value: string }; count: number }>(facetPipeline),
    Product.aggregate<{ min: number; max: number }>(priceAgg),
  ]);
  const facetMap = new Map<string, Facet>();
  for (const r of facetRows) {
    const f = facetMap.get(r._id.name) ?? { name: r._id.name, values: [] };
    if (f.values.length < 30) f.values.push({ value: r._id.value, count: r.count });
    facetMap.set(r._id.name, f);
  }
  return {
    products: await toCards(sid, docs as CardSource[]),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    facets: [...facetMap.values()].slice(0, 8),
    priceRange: priceRange[0] ? { min: priceRange[0].min, max: priceRange[0].max } : null,
    category,
    collection,
  };
}

export async function searchSuggestions(storeId: string, q: string) {
  const term = q.trim().slice(0, 60);
  if (term.length < 2) return [];
  return cached(tenantKey(storeId, "suggest", term.toLowerCase()), 60, async () => {
    const docs = await Product.find({ storeId: new Types.ObjectId(storeId), status: "ACTIVE", name: { $regex: escapeRegex(term), $options: "i" } })
      .sort({ salesCount: -1 })
      .limit(6)
      .select("name slug images priceMin")
      .lean();
    return docs.map((d) => ({ name: d.name, slug: d.slug, image: d.images?.[0]?.url ?? null, price: d.priceMin }));
  });
}

export type VariantDto = { id: string; optionValues: string[]; title: string; price: number; mrp: number; available: number; image: string | null; sku: string | null };

export async function getProductDetail(storeId: string, slug: string) {
  const sid = new Types.ObjectId(storeId);
  const p = await Product.findOne({ storeId: sid, slug, status: "ACTIVE" }).lean();
  if (!p) return null;
  const [variants, category, reviews, related] = await Promise.all([
    ProductVariant.find({ storeId: sid, productId: p._id, active: true }).sort({ position: 1 }).lean(),
    p.categoryId ? Category.findOne({ storeId: sid, _id: p.categoryId }).select("name slug").lean() : null,
    Review.find({ storeId: sid, productId: p._id, status: "APPROVED" }).sort({ createdAt: -1 }).limit(20).lean(),
    Product.find({ storeId: sid, status: "ACTIVE", _id: { $ne: p._id }, ...(p.categoryId ? { categoryId: p.categoryId } : {}) }).sort({ salesCount: -1 }).limit(8).select(CARD_FIELDS).lean(),
  ]);
  return {
    product: {
      id: String(p._id),
      name: p.name,
      slug: p.slug,
      description: p.description, // sanitized on write
      shortDescription: p.shortDescription,
      vendor: p.vendor,
      tags: p.tags,
      images: p.images.map((i: { url: string; alt?: string | null }) => ({ url: i.url, alt: i.alt || p.name })) as { url: string; alt: string }[],
      options: p.options.map((o: { name?: string | null; values: string[] }) => ({ name: o.name ?? "", values: o.values })) as { name: string; values: string[] }[],
      attributes: p.attributes.map((a: { name?: string | null; value?: string | null }) => ({ name: a.name ?? "", value: a.value ?? "" })) as { name: string; value: string }[],
      ratingAvg: p.ratingAvg,
      ratingCount: p.ratingCount,
      seo: p.seo,
      priceMin: p.priceMin,
      mrpMax: p.mrpMax,
    },
    variants: variants.map<VariantDto>((v) => ({ id: String(v._id), optionValues: v.optionValues, title: v.title, price: v.price, mrp: v.mrp, available: Math.max(0, v.onHand - v.reserved), image: v.image ?? null, sku: v.sku ?? null })),
    category: category ? { name: category.name, slug: category.slug } : null,
    reviews: reviews.map((r) => ({ id: String(r._id), author: r.authorName, rating: r.rating, title: r.title, body: r.body, date: r.createdAt!.toISOString() })),
    related: await toCards(sid, related as CardSource[]),
  };
}

export async function listStorefrontCategories(storeId: string) {
  return cached(tenantKey(storeId, "nav-categories"), 120, async () => {
    const cats = await Category.find({ storeId: new Types.ObjectId(storeId), active: true }).sort({ sortOrder: 1, name: 1 }).limit(60).lean();
    return cats.map((c) => ({ id: String(c._id), name: c.name, slug: c.slug, parentId: c.parentId ? String(c.parentId) : null, image: c.image?.url ?? null }));
  });
}

export async function cardsByIds(storeId: string, ids: string[]) {
  const sid = new Types.ObjectId(storeId);
  const valid = ids.filter((i) => /^[a-f0-9]{24}$/.test(i)).slice(0, 200).map((i) => new Types.ObjectId(i));
  if (!valid.length) return [];
  const docs = await Product.find({ storeId: sid, status: "ACTIVE", _id: { $in: valid } }).select(CARD_FIELDS).lean();
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  return toCards(sid, valid.map((v) => byId.get(String(v))).filter(Boolean) as CardSource[]);
}

/** For sitemaps: all public URLs of one store. */
export async function sitemapEntries(storeId: string) {
  const sid = new Types.ObjectId(storeId);
  const [products, cats, cols] = await Promise.all([
    Product.find({ storeId: sid, status: "ACTIVE" }).select("slug updatedAt").limit(5000).lean(),
    Category.find({ storeId: sid, active: true }).select("slug updatedAt").lean(),
    Collection.find({ storeId: sid, active: true }).select("slug updatedAt").lean(),
  ]);
  return { products, cats, cols };
}
