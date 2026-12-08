/**
 * DEVELOPMENT-ONLY demo seed. Creates clearly labelled demonstration stores through the real
 * service layer (validation, quotas, transactions and inventory all apply).
 *
 *   npm run db:seed -- --confirm
 *
 * Safety rails:
 *  - refuses when NODE_ENV=production (no override),
 *  - refuses non-local databases unless --allow-remote is also passed,
 *  - requires --confirm,
 *  - is idempotent: an existing demo account is reported and left untouched.
 * All demo stores carry isDemo=true and "(Demo)" in their names; policy text says it is sample text.
 */
import "./_bootstrap";
import { arg, dbHost, isLocalDb } from "./_bootstrap";
import mongoose from "mongoose";
import { gradientPng } from "./lib/png";

const DEMO_EMAIL = "demo@commerceos.dev";

type Spec = {
  name: string;
  slug: string;
  category: string;
  themeId: "atelier" | "minimal" | "market";
  palette: [string, string][];
  categories: string[];
  products: { name: string; cat: number; price: number; mrp?: number; sizes?: string[]; stock: number; desc: string }[];
};

const STORES: Spec[] = [
  {
    name: "Linen & Loom (Demo)",
    slug: "linen-loom-demo",
    category: "fashion",
    themeId: "atelier",
    palette: [["#E8DFD3", "#A67C52"], ["#F2ECE4", "#7D6A58"], ["#D9CFC1", "#4A3F35"], ["#EFE6DA", "#B08D6E"]],
    categories: ["Dresses", "Shirts", "Accessories"],
    products: [
      { name: "Handwoven Linen Dress", cat: 0, price: 349900, mrp: 429900, sizes: ["S", "M", "L"], stock: 6, desc: "Breathable handwoven linen with a relaxed silhouette." },
      { name: "Block-Print Midi Dress", cat: 0, price: 289900, sizes: ["S", "M", "L", "XL"], stock: 5, desc: "Hand block-printed cotton, finished with a tie waist." },
      { name: "Khadi Everyday Shirt", cat: 1, price: 189900, sizes: ["M", "L", "XL"], stock: 8, desc: "Soft khadi cotton shirt for warm days." },
      { name: "Indigo Overshirt", cat: 1, price: 239900, mrp: 279900, sizes: ["M", "L"], stock: 4, desc: "Naturally dyed indigo overshirt with horn buttons." },
      { name: "Woven Tote Bag", cat: 2, price: 129900, stock: 10, desc: "Sturdy handwoven tote with cotton lining." },
      { name: "Silk Scarf", cat: 2, price: 99900, stock: 3, desc: "Lightweight silk scarf with a hand-rolled hem." },
    ],
  },
  {
    name: "Daily Basket (Demo)",
    slug: "daily-basket-demo",
    category: "grocery",
    themeId: "market",
    palette: [["#FFF4D6", "#F2A93B"], ["#E3F4E1", "#3C9A5F"], ["#FDE7E1", "#E0603A"], ["#E6F0FA", "#2F6DB5"]],
    categories: ["Staples", "Snacks", "Beverages"],
    products: [
      { name: "Cold-Pressed Groundnut Oil 1L", cat: 0, price: 34900, mrp: 39900, stock: 40, desc: "Wood-pressed groundnut oil." },
      { name: "Organic Toor Dal 1kg", cat: 0, price: 18900, stock: 60, desc: "Unpolished organic toor dal." },
      { name: "Millet Cookies 200g", cat: 1, price: 12900, mrp: 14900, stock: 35, desc: "Baked ragi and jowar cookies." },
      { name: "Roasted Makhana 100g", cat: 1, price: 14900, stock: 25, desc: "Lightly salted roasted fox nuts." },
      { name: "Assam Tea 250g", cat: 2, price: 24900, stock: 30, desc: "Strong CTC Assam tea." },
      { name: "Filter Coffee Powder 500g", cat: 2, price: 32900, stock: 2, desc: "80:20 coffee–chicory blend." },
    ],
  },
  {
    name: "North Studio (Demo)",
    slug: "north-studio-demo",
    category: "home-decor",
    themeId: "minimal",
    palette: [["#F1F1EF", "#9AA5A0"], ["#EEF0F4", "#5B6B84"], ["#F4EFEA", "#B9876A"], ["#EDF2EE", "#6E8B74"]],
    categories: ["Ceramics", "Textiles", "Lighting"],
    products: [
      { name: "Stoneware Mug Set of 2", cat: 0, price: 89900, stock: 12, desc: "Matte-glazed stoneware mugs." },
      { name: "Speckled Serving Bowl", cat: 0, price: 129900, mrp: 149900, stock: 7, desc: "Wheel-thrown bowl with speckled glaze." },
      { name: "Cotton Throw Blanket", cat: 1, price: 249900, sizes: ["Single", "Double"], stock: 6, desc: "Waffle-weave cotton throw." },
      { name: "Linen Cushion Cover", cat: 1, price: 69900, sizes: ["16 in", "18 in"], stock: 15, desc: "Stonewashed linen cushion cover." },
      { name: "Rattan Pendant Lamp", cat: 2, price: 399900, stock: 3, desc: "Hand-woven rattan pendant shade." },
      { name: "Brass Table Lamp", cat: 2, price: 549900, stock: 0, desc: "Solid brass lamp with linen shade." },
    ],
  },
];

const POLICY_TEXT = (store: string) =>
  `<p><strong>Sample text for a demonstration store.</strong> ${store} is not a real business and this is not a real policy. Merchants write their own policies in the Start Now page editor.</p>`;

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed: NODE_ENV=production.");
  if (arg("confirm") !== "true") throw new Error("Seeding writes demo data. Re-run with --confirm.");
  if (!isLocalDb() && arg("allow-remote") !== "true") throw new Error(`Refusing to seed non-local database (${dbHost()}). Pass --allow-remote only for a disposable staging database.`);

  const { connectDb } = await import("@/lib/db/connect");
  const { User, Store } = await import("@/models");
  const { hashPassword, randomToken } = await import("@/lib/auth/password");
  const { createStore } = await import("@/server/services/store.service");
  const { systemMerchantCtx } = await import("@/server/context");
  const { saveCategory } = await import("@/server/services/catalog.service");
  const { saveProduct } = await import("@/server/services/product.service");
  const { uploadMedia } = await import("@/server/services/media.service");
  const { getDraft, saveDraft, publishSite, changeTheme } = await import("@/server/services/site.service");
  const { updateSettings } = await import("@/server/services/settings.service");
  const { saveCoupon } = await import("@/server/services/coupon.service");
  const { completeOnboardingStep } = await import("@/server/services/store.service");
  await connectDb();

  if (await User.exists({ email: DEMO_EMAIL })) {
    if (process.argv.includes("--reset-password")) {
      // Dev convenience: the password is only printed once at creation time.
      const fresh = randomToken(12);
      await User.updateOne({ email: DEMO_EMAIL }, { $set: { passwordHash: await hashPassword(fresh) } });
      console.log(`Demo password reset on ${dbHost()}.
  Merchant login: ${DEMO_EMAIL}
  Password:       ${fresh}`);
      await mongoose.disconnect();
      return;
    }
    console.log(`Demo data already present on ${dbHost()} (account ${DEMO_EMAIL}). Nothing changed. Use --reset-password to set a new password.`);
    await mongoose.disconnect();
    return;
  }
  const password = randomToken(12);
  const user = await User.create({ email: DEMO_EMAIL, name: "Demo Merchant", passwordHash: await hashPassword(password), emailVerifiedAt: new Date() });
  const userId = String(user._id);

  for (const spec of STORES) {
    const { storeId } = await createStore(userId, { name: spec.name, slug: spec.slug, category: spec.category, email: DEMO_EMAIL, phone: "9000000000" });
    await Store.updateOne({ _id: storeId }, { $set: { isDemo: true } });
    const ctx = systemMerchantCtx(storeId, userId);
    if (spec.themeId !== "minimal") await changeTheme(ctx, spec.themeId, { applyTemplate: true });
    await completeOnboardingStep(ctx, "theme").catch(() => undefined);

    const img = async (i: number, label: string, w = 800, h = 1000, shape: "circle" | "arch" | "none" = "circle") => {
      const [from, to] = spec.palette[i % spec.palette.length];
      const m = await uploadMedia(ctx, { data: gradientPng(w, h, from, to, shape), name: `${label}.png` }, "products", `${label} (demo artwork)`);
      return { url: m.url, assetId: m.id, alt: `${label} (demo artwork)` };
    };

    const catIds: string[] = [];
    for (const [i, name] of spec.categories.entries()) {
      const c = await saveCategory(ctx, null, { name, image: await img(i, name, 600, 600, "arch") });
      catIds.push(c.id);
    }
    for (const [i, p] of spec.products.entries()) {
      const sizes = p.sizes ?? [];
      await saveProduct(ctx, null, {
        name: p.name,
        description: `<p>${p.desc}</p><p><em>Demo product — not for sale.</em></p>`,
        shortDescription: p.desc,
        categoryId: catIds[p.cat],
        status: "ACTIVE",
        images: [await img(i, p.name), await img(i + 1, `${p.name} detail`, 800, 1000, "arch")],
        options: sizes.length ? [{ name: "Size", values: sizes }] : [],
        variants: sizes.length
          ? sizes.map((s) => ({ optionValues: [s], price: p.price, ...(p.mrp ? { mrp: p.mrp } : {}), initialStock: p.stock }))
          : [{ optionValues: [], price: p.price, ...(p.mrp ? { mrp: p.mrp } : {}), initialStock: p.stock }],
      });
    }

    await updateSettings(ctx, "business", { legalName: spec.name, supportEmail: DEMO_EMAIL, address: { line1: "Demo address — not a real location", city: "Bengaluru", state: "Karnataka", pincode: "560001" } });
    await updateSettings(ctx, "shipping", { flatRate: 4900, freeAbove: 99900, processingDays: 1, deliveryDaysMin: 3, deliveryDaysMax: 7, serviceability: "ALL_INDIA", pincodePrefixes: [], states: [], zones: [] });
    await saveCoupon(ctx, null, { code: "WELCOME10", type: "PERCENT", value: 1000, maxDiscount: 20000, firstOrderOnly: true });

    const hero = await img(0, `${spec.name} hero`, 1600, 900, "arch");
    const d = await getDraft(ctx);
    for (const page of d.pages) {
      if (page.type === "policy") {
        page.status = "live";
        (page.sections[0].settings as { html: string }).html = POLICY_TEXT(spec.name);
      }
      for (const s of page.sections) {
        const st = s.settings as Record<string, unknown>;
        if (s.type === "hero-banner") Object.assign(st, { image: { url: hero.url, alt: hero.alt }, eyebrow: "Demonstration store" });
        if (s.type === "split-image-text") st.image = { url: hero.url, alt: hero.alt };
      }
    }
    await saveDraft(ctx, { revision: d.revision, site: d });
    await publishSite(ctx, "Demo seed");
    console.log(`  ✓ ${spec.name} → /store/${spec.slug}`);
  }

  console.log(`\nDemo data created on ${dbHost()}.\n  Merchant login: ${DEMO_EMAIL}\n  Password:       ${password}\n(Shown once. Demo stores are labelled "(Demo)" and flagged isDemo.)`);
  await mongoose.disconnect();
}

main().catch(async (e) => {
  console.error(e instanceof Error ? e.message : e);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
