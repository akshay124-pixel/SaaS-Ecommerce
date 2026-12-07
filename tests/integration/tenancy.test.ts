import { describe, expect, it, beforeAll } from "vitest";
import { Types } from "mongoose";
import { Product, Order, Customer, MediaAsset, SiteDraft, DomainMapping } from "@/models";
import { TenantScopeError } from "@/lib/db/tenant-plugin";
import { cache, tenantKey, cached } from "@/lib/cache";
import { createMerchant, createProduct, publishStore, checkout, guest } from "./helpers";
import { getProductForEdit, saveProduct, deleteProduct, bulkSetStatus } from "@/server/services/product.service";
import { getOrderDetail, updateOrderStatus, exportOrdersCsv, recordCodCollection } from "@/server/services/order.service";
import { getCustomerDetail, listCustomers } from "@/server/services/customer.service";
import { getDraft, saveDraft, publishSite, createPreviewToken, verifyPreviewToken, restoreIntoDraft } from "@/server/services/site.service";
import { deleteMedia, updateMediaAlt } from "@/server/services/media.service";
import { addDomain } from "@/server/services/domain.service";
import { adjustInventory } from "@/server/services/inventory.service";
import { saveCoupon } from "@/server/services/coupon.service";
import { saveCategory } from "@/server/services/catalog.service";
import { getCartView, addToCart } from "@/server/services/cart.service";
import { getCustomerOrder } from "@/server/services/order.service";
import { requireStoreAccess } from "@/server/context";
import { createPlatformSession } from "@/server/auth/session";
import { testCookies } from "../setup";
import { setPlanLimits } from "./helpers";

type M = Awaited<ReturnType<typeof createMerchant>>;
let A: M;
let B: M;
let bProduct: { productId: string; variantIds: string[] };
let bOrder: { orderId: string; accessToken: string | null; total: number };
let bCustomerId: string;
let bMediaId: string;

beforeAll(async () => {
  A = await createMerchant("Alpha");
  B = await createMerchant("Beta");
  await publishStore(A.ctx);
  await publishStore(B.ctx);
  bProduct = await createProduct(B.ctx, { name: "Beta Secret Product", price: 77700, stock: 5, sku: "SAME-SKU" });
  bOrder = await checkout(guest(B.storeId), bProduct.variantIds[0], 1);
  const o = await Order.findOne({ storeId: B.ctx.storeOid, _id: new Types.ObjectId(bOrder.orderId) }).lean();
  bCustomerId = String(o!.customerId);
  const asset = await MediaAsset.create({ storeId: B.ctx.storeOid, provider: "local", key: `${B.storeId}/x.png`, url: `/api/media/file/${B.storeId}/x.png`, bytes: 10, folder: "general" });
  bMediaId = String(asset._id);
});

describe("defense in depth: tenant guard plugin", () => {
  it("throws on any unscoped tenant query", async () => {
    await expect(Product.find({})).rejects.toBeInstanceOf(TenantScopeError);
    await expect(Order.findOne({ _id: new Types.ObjectId(bOrder.orderId) })).rejects.toBeInstanceOf(TenantScopeError);
    await expect(Order.aggregate([{ $match: {} }])).rejects.toBeInstanceOf(TenantScopeError);
    await expect(Customer.updateMany({}, { $set: { name: "x" } })).rejects.toBeInstanceOf(TenantScopeError);
    await expect(Product.create({ name: "No store", slug: "no-store" })).rejects.toBeInstanceOf(TenantScopeError);
  });
});

describe("Store A cannot access Store B", () => {
  it("products (read / edit / delete / bulk)", async () => {
    await expect(getProductForEdit(A.ctx, bProduct.productId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(saveProduct(A.ctx, bProduct.productId, { name: "Hijacked", variants: [{ optionValues: [], price: 1 }] })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(deleteProduct(A.ctx, bProduct.productId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const r = await bulkSetStatus(A.ctx, [bProduct.productId], "ARCHIVED");
    expect(r.updated).toBe(0);
    const p = await Product.findOne({ storeId: B.ctx.storeOid, _id: new Types.ObjectId(bProduct.productId) }).lean();
    expect(p!.name).toBe("Beta Secret Product");
    expect(p!.status).toBe("ACTIVE");
  });

  it("allows the same SKU in different stores but not within one", async () => {
    await expect(createProduct(A.ctx, { sku: "SAME-SKU" })).resolves.toBeTruthy();
    await expect(createProduct(B.ctx, { sku: "SAME-SKU" })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("inventory", async () => {
    await expect(adjustInventory(A.ctx, { variantId: bProduct.variantIds[0], mode: "set", value: 999 })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("customers", async () => {
    await expect(getCustomerDetail(A.ctx, bCustomerId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const list = await listCustomers(A.ctx, {});
    expect(list.items.some((c) => String(c._id) === bCustomerId)).toBe(false);
  });

  it("orders (read / update / COD / export)", async () => {
    await expect(getOrderDetail(A.ctx, bOrder.orderId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(updateOrderStatus(A.ctx, bOrder.orderId, { to: "CANCELLED" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(recordCodCollection(A.ctx, bOrder.orderId, { amount: bOrder.total })).rejects.toMatchObject({ code: "NOT_FOUND" });
    const csv = await exportOrdersCsv(A.ctx, {});
    expect(csv).not.toContain(String(bOrder.total / 100));
    expect(csv.split("\r\n").filter(Boolean)).toHaveLength(1); // header only
  });

  it("theme / draft / publishing: A's services only ever touch A's site", async () => {
    const before = await SiteDraft.findOne({ storeId: B.ctx.storeOid }).lean();
    const aDraft = await getDraft(A.ctx);
    aDraft.pages[0].title = "Alpha home";
    await saveDraft(A.ctx, { revision: aDraft.revision, site: aDraft });
    await publishSite(A.ctx);
    const after = await SiteDraft.findOne({ storeId: B.ctx.storeOid }).lean();
    expect(after!.revision).toBe(before!.revision);
    expect(JSON.stringify(after!.pages)).toBe(JSON.stringify(before!.pages));
  });

  it("cannot restore B's published versions into A's draft", async () => {
    const { PublishedVersion } = await import("@/models");
    const bv = await PublishedVersion.findOne({ storeId: B.ctx.storeOid }).lean();
    await expect(restoreIntoDraft(A.ctx, { kind: "version", id: String(bv!._id) })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("cannot embed B's media in A's website", async () => {
    const d = await getDraft(A.ctx);
    const hero = d.pages[0].sections.find((s) => s.type === "hero-banner" || s.type === "hero-slideshow");
    const target = hero ?? d.pages[0].sections[0];
    (target.settings as Record<string, unknown>).image = { url: `/api/media/file/${B.storeId}/x.png`, alt: "" };
    if (target.type !== "hero-banner") target.type = "hero-banner";
    await expect(saveDraft(A.ctx, { revision: d.revision, site: d })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("media", async () => {
    await expect(deleteMedia(A.ctx, bMediaId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(updateMediaAlt(A.ctx, bMediaId, "pwned")).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await MediaAsset.exists({ storeId: B.ctx.storeOid, _id: new Types.ObjectId(bMediaId) })).toBeTruthy();
  });

  it("cannot reference B's records from A's resources", async () => {
    const bCat = await saveCategory(B.ctx, null, { name: "Beta Cat" });
    await expect(saveProduct(A.ctx, null, { name: "Cross ref product", categoryId: bCat.id, variants: [{ optionValues: [], price: 100 }] })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(saveCoupon(A.ctx, null, { code: "STEAL", type: "FIXED", value: 100, productIds: [bProduct.productId] })).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("draft previews: A's preview token does not open B's draft", async () => {
    const tokenA = await createPreviewToken(A.ctx);
    expect(verifyPreviewToken(tokenA, A.storeId)).toBe(true);
    expect(verifyPreviewToken(tokenA, B.storeId)).toBe(false);
    const forged = tokenA.replace(A.storeId, B.storeId);
    expect(verifyPreviewToken(forged, B.storeId)).toBe(false);
  });

  it("domains: A cannot claim a domain already connected to B", async () => {
    await setPlanLimits(A.storeId, {});
    await addDomain(B.ctx, "shop.beta-example.com");
    await expect(addDomain(A.ctx, "shop.beta-example.com")).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await DomainMapping.countDocuments({ storeId: A.ctx.storeOid })).toBe(0);
  });

  it("carts never mix tenants: B's variant cannot be added to A's cart", async () => {
    await expect(addToCart(guest(A.storeId), bProduct.variantIds[0], 1)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const sharedToken = "shared-guest-token-across-stores-123";
    await addToCart(guest(B.storeId, sharedToken), bProduct.variantIds[0], 1);
    const aView = await getCartView(guest(A.storeId, sharedToken));
    expect(aView.lines).toHaveLength(0);
  });

  it("customer order access is per store and per customer", async () => {
    expect(await getCustomerOrder(A.storeId, null, bOrder.orderId, bOrder.accessToken)).toBeNull();
    expect(await getCustomerOrder(B.storeId, null, bOrder.orderId, "guessed-token")).toBeNull();
    expect(await getCustomerOrder(B.storeId, null, bOrder.orderId, bOrder.accessToken)).not.toBeNull();
  });

  it("cache keys are tenant-namespaced", async () => {
    await cached(tenantKey(B.storeId, "probe"), 60, async () => "beta-secret");
    const fromA = await cache().get(tenantKey(A.storeId, "probe"));
    expect(fromA).toBeNull();
  });
});

describe("session-based store access (RBAC through requireStoreAccess)", () => {
  it("rejects a signed-in merchant of A trying to open store B", async () => {
    testCookies.clear();
    await createPlatformSession(A.userId);
    await expect(requireStoreAccess(B.storeId, "orders.view")).rejects.toMatchObject({ code: "NOT_FOUND" });
    const ctx = await requireStoreAccess(A.storeId, "orders.view");
    expect(ctx.storeId).toBe(A.storeId);
    await expect(requireStoreAccess("not-an-id")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("enforces role permissions within a store", async () => {
    const { StoreMembership, User } = await import("@/models");
    const { hashPassword } = await import("@/lib/auth/password");
    const analyst = await User.create({ name: "Analyst", email: "analyst@test.dev", passwordHash: await hashPassword("password123") });
    await StoreMembership.create({ storeId: A.ctx.storeOid, userId: analyst._id, role: "ANALYST" });
    testCookies.clear();
    await createPlatformSession(String(analyst._id));
    await expect(requireStoreAccess(A.storeId, "analytics.view")).resolves.toBeTruthy();
    await expect(requireStoreAccess(A.storeId, "orders.edit")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(requireStoreAccess(A.storeId, "store.publish")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("stored content safety", () => {
  it("sanitises rich text on draft save", async () => {
    const d = await getDraft(A.ctx);
    const about = d.pages.find((p) => p.slug === "about")!;
    (about.sections[0].settings as { html: string }).html = '<p>ok</p><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:x">l</a>';
    await saveDraft(A.ctx, { revision: d.revision, site: d });
    const html = ((await getDraft(A.ctx)).pages.find((p) => p.slug === "about")!.sections[0].settings as { html: string }).html;
    expect(html).toContain("<p>ok</p>");
    expect(html).not.toMatch(/script|onerror|javascript|<img/i);
  });
});
