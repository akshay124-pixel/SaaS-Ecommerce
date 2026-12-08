import { Types } from "mongoose";
import { User, Store, Plan, Subscription, Product, ProductVariant } from "@/models";
import { hashPassword } from "@/lib/auth/password";
import { createStore } from "@/server/services/store.service";
import { saveProduct } from "@/server/services/product.service";
import { systemMerchantCtx, type MerchantCtx } from "@/server/context";
import { publishSite, getDraft, saveDraft } from "@/server/services/site.service";
import { updateSettings } from "@/server/services/settings.service";
import { addToCart, type CartOwner } from "@/server/services/cart.service";
import { placeOrder } from "@/server/services/checkout.service";
import { getCartView } from "@/server/services/cart.service";

let seq = 0;
export async function createMerchant(label: string) {
  seq++;
  const user = await User.create({ name: `${label} Owner`, email: `${label.toLowerCase()}${seq}@test.dev`, passwordHash: await hashPassword("password123"), emailVerifiedAt: new Date() });
  const { storeId } = await createStore(String(user._id), {
    name: `${label} Store`,
    slug: `${label.toLowerCase()}-store-${seq}`,
    category: "fashion",
    email: `${label.toLowerCase()}${seq}@test.dev`,
    phone: "9876543210",
  });
  const ctx = systemMerchantCtx(storeId, String(user._id));
  return { userId: String(user._id), storeId, ctx };
}

export async function createProduct(ctx: MerchantCtx, opts: { name?: string; price?: number; stock?: number; sizes?: string[]; sku?: string } = {}) {
  const sizes = opts.sizes ?? [];
  const { id } = await saveProduct(ctx, null, {
    name: opts.name ?? `Product ${++seq}`,
    status: "ACTIVE",
    options: sizes.length ? [{ name: "Size", values: sizes }] : [],
    variants: sizes.length
      ? sizes.map((s, i) => ({ optionValues: [s], price: opts.price ?? 50000, initialStock: opts.stock ?? 10, sku: opts.sku ? `${opts.sku}-${i}` : "" }))
      : [{ optionValues: [], price: opts.price ?? 50000, initialStock: opts.stock ?? 10, sku: opts.sku ?? "" }],
  });
  const variants = await ProductVariant.find({ storeId: ctx.storeOid, productId: new Types.ObjectId(id) }).lean();
  return { productId: id, variantIds: variants.map((v) => String(v._id)) };
}

/** Publishes the store after completing the launch checklist's required items (product, address, policies). */
export async function publishStore(ctx: MerchantCtx) {
  if (!(await Product.exists({ storeId: ctx.storeOid, status: "ACTIVE", totalAvailable: { $gt: 0 } }))) await createProduct(ctx, { name: "Launch product", stock: 5 });
  await updateSettings(ctx, "business", { address: { name: "Asha Rao", phone: "9876543210", line1: "12 MG Road", city: "Bengaluru", state: "Karnataka", pincode: "560001" } });
  const d = await getDraft(ctx);
  for (const p of d.pages) if (p.type === "policy") {
    p.status = "live";
    (p.sections[0].settings as { html: string }).html = "<p>Policy text written by the merchant for testing purposes only.</p>";
  }
  await saveDraft(ctx, { revision: d.revision, site: d });
  await updateSettings(ctx, "shipping", { flatRate: 0, freeAbove: null, processingDays: 1, deliveryDaysMin: 2, deliveryDaysMax: 5, serviceability: "ALL_INDIA", pincodePrefixes: [], states: [], zones: [] });
  return publishSite(ctx, "test publish");
}

export const address = { name: "Asha Rao", phone: "9876543210", line1: "12 MG Road", line2: "", landmark: "", city: "Bengaluru", state: "Karnataka" as const, pincode: "560001", country: "IN" as const };

export function guest(storeId: string, token = `guest-token-${Math.random().toString(36).slice(2)}-xxxxxxxx`): CartOwner {
  return { storeId, customerId: null, guestToken: token };
}

export async function checkout(owner: CartOwner, variantId: string, qty = 1, extra: Record<string, unknown> = {}) {
  await addToCart(owner, variantId, qty);
  const view = await getCartView(owner, { address });
  return placeOrder(owner, { email: `buyer${++seq}@test.dev`, address, paymentMethod: "COD", idempotencyKey: `idem-${Date.now()}-${seq}-abcdefgh`, expectedTotal: view.pricing.total, ...extra }, "127.0.0.1");
}

export async function setPlanLimits(storeId: string, limits: Partial<{ products: number; staff: number; storageMb: number; pages: number }>) {
  const sub = await Subscription.findOne({ storeId: new Types.ObjectId(storeId) }).lean();
  await Subscription.updateOne({ storeId: new Types.ObjectId(storeId) }, { $set: { "plan.limits": { ...sub!.plan.limits, ...limits } } });
}

export { Store, Plan };
