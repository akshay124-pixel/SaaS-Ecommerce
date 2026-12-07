import { Schema, defineModel, oid } from "./_define";

const Seo = new Schema({ title: { type: String, maxlength: 70, default: "" }, description: { type: String, maxlength: 170, default: "" } }, { _id: false });
const Img = new Schema({ url: { type: String, required: true }, assetId: { type: oid, default: null }, alt: { type: String, default: "" } }, { _id: false });

/* ───────────── Category ───────────── */
const CategorySchema = new Schema(
  {
    storeId: { type: oid, required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true },
    parentId: { type: oid, default: null },
    description: { type: String, default: "", maxlength: 1000 },
    image: { type: Img, default: null },
    sortOrder: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
    seo: { type: Seo, default: () => ({}) },
  },
  { timestamps: true },
);
CategorySchema.index({ storeId: 1, slug: 1 }, { unique: true });
CategorySchema.index({ storeId: 1, parentId: 1, sortOrder: 1 });
export const Category = defineModel("Category", CategorySchema, { tenant: true });

/* ───────────── Collection ───────────── */
const CollectionSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true },
    description: { type: String, default: "", maxlength: 2000 },
    image: { type: Img, default: null },
    type: { type: String, enum: ["MANUAL", "AUTOMATED"], default: "MANUAL" },
    rules: {
      type: [new Schema({ field: { type: String, enum: ["tag", "vendor", "category", "price_below", "price_above"] }, value: String }, { _id: false })],
      default: [],
    },
    featured: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    seo: { type: Seo, default: () => ({}) },
  },
  { timestamps: true },
);
CollectionSchema.index({ storeId: 1, slug: 1 }, { unique: true });
CollectionSchema.index({ storeId: 1, active: 1, sortOrder: 1 });
export const Collection = defineModel("Collection", CollectionSchema, { tenant: true });

/* ───────────── Product ───────────── */
const ProductSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true },
    description: { type: String, default: "", maxlength: 50000 }, // sanitized HTML
    shortDescription: { type: String, default: "", maxlength: 300 },
    categoryId: { type: oid, default: null },
    collectionIds: { type: [oid], default: [] },
    vendor: { type: String, default: "", maxlength: 80 },
    tags: { type: [String], default: [] },
    status: { type: String, enum: ["DRAFT", "ACTIVE", "ARCHIVED"], default: "DRAFT" },
    images: { type: [Img], default: [] },
    options: { type: [new Schema({ name: String, values: [String] }, { _id: false })], default: [] },
    attributes: { type: [new Schema({ name: String, value: String }, { _id: false })], default: [] },
    taxRateBp: { type: Number, default: 0, min: 0, max: 5000 }, // GST etc, basis points, inclusive pricing
    weightGrams: { type: Number, default: 0 },
    dimensionsCm: { type: new Schema({ l: Number, w: Number, h: Number }, { _id: false }), default: null },
    seo: { type: Seo, default: () => ({}) },
    // Denormalised for listing/filtering (maintained by the product service):
    priceMin: { type: Number, default: 0 },
    priceMax: { type: Number, default: 0 },
    mrpMax: { type: Number, default: 0 },
    totalAvailable: { type: Number, default: 0 },
    variantCount: { type: Number, default: 0 },
    salesCount: { type: Number, default: 0 },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
ProductSchema.index({ storeId: 1, slug: 1 }, { unique: true });
ProductSchema.index({ storeId: 1, status: 1, createdAt: -1 });
ProductSchema.index({ storeId: 1, status: 1, categoryId: 1 });
ProductSchema.index({ storeId: 1, collectionIds: 1, status: 1 });
ProductSchema.index({ storeId: 1, status: 1, priceMin: 1 });
ProductSchema.index({ storeId: 1, status: 1, salesCount: -1 });
ProductSchema.index({ storeId: 1, tags: 1 });
// Text index with an equality prefix: every text search MUST be scoped to one store.
ProductSchema.index({ storeId: 1, name: "text", tags: "text", vendor: "text", shortDescription: "text" }, { weights: { name: 10, tags: 4, vendor: 3, shortDescription: 1 }, name: "store_text" });
export const Product = defineModel("Product", ProductSchema, { tenant: true });

/* ───────────── ProductVariant ───────────── */
const VariantSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    productId: { type: oid, required: true },
    optionValues: { type: [String], default: [] }, // ordered by product.options
    optionKey: { type: String, required: true }, // normalised join of optionValues (uniqueness)
    title: { type: String, default: "Default" },
    sku: { type: String, default: null, trim: true },
    barcode: { type: String, default: "" },
    price: { type: Number, required: true, min: 0 },
    mrp: { type: Number, default: 0, min: 0 },
    costPrice: { type: Number, default: 0, min: 0 },
    weightGrams: { type: Number, default: 0 },
    image: { type: String, default: null },
    onHand: { type: Number, default: 0, min: 0 },
    reserved: { type: Number, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 5 },
    active: { type: Boolean, default: true },
    position: { type: Number, default: 0 },
  },
  { timestamps: true },
);
VariantSchema.index({ storeId: 1, productId: 1, optionKey: 1 }, { unique: true });
VariantSchema.index({ storeId: 1, sku: 1 }, { unique: true, partialFilterExpression: { sku: { $type: "string" } } });
VariantSchema.index({ storeId: 1, productId: 1, position: 1 });
export const ProductVariant = defineModel("ProductVariant", VariantSchema, { tenant: true });

/* ───────────── InventoryMovement ───────────── */
const InventoryMovementSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    variantId: { type: oid, required: true },
    productId: { type: oid, required: true },
    onHandDelta: { type: Number, default: 0 },
    reservedDelta: { type: Number, default: 0 },
    reason: { type: String, enum: ["INITIAL", "ADJUSTMENT", "RESTOCK", "ORDER_RESERVED", "ORDER_SHIPPED", "ORDER_RELEASED", "RETURN_RESTOCKED", "RTO_RESTOCKED", "IMPORT"], required: true },
    note: { type: String, default: "" },
    refType: { type: String, default: null },
    refId: { type: String, default: null },
    actorId: { type: oid, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
InventoryMovementSchema.index({ storeId: 1, variantId: 1, createdAt: -1 });
InventoryMovementSchema.index({ storeId: 1, createdAt: -1 });
export const InventoryMovement = defineModel("InventoryMovement", InventoryMovementSchema, { tenant: true });

/* ───────────── StorefrontCustomer ───────────── */
const AddressSchema = new Schema(
  {
    name: { type: String, required: true, maxlength: 100 },
    phone: { type: String, required: true, maxlength: 20 },
    line1: { type: String, required: true, maxlength: 200 },
    line2: { type: String, default: "", maxlength: 200 },
    landmark: { type: String, default: "", maxlength: 120 },
    city: { type: String, required: true, maxlength: 80 },
    state: { type: String, required: true, maxlength: 80 },
    pincode: { type: String, required: true, maxlength: 10 },
    country: { type: String, default: "IN" },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true },
);
const CustomerSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, default: "", maxlength: 100 },
    phone: { type: String, default: "" },
    passwordHash: { type: String, default: null, select: false },
    registered: { type: Boolean, default: false },
    status: { type: String, enum: ["ACTIVE", "SUSPENDED"], default: "ACTIVE" },
    addresses: { type: [AddressSchema], default: [], validate: [(v: unknown[]) => v.length <= 10, "Maximum 10 addresses"] },
    acceptsMarketing: { type: Boolean, default: false },
    ordersCount: { type: Number, default: 0 },
    totalSpent: { type: Number, default: 0 },
    lastOrderAt: { type: Date, default: null },
    failedLogins: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    recentlyViewed: { type: [oid], default: [] },
    notes: { type: String, default: "" },
  },
  { timestamps: true },
);
CustomerSchema.index({ storeId: 1, email: 1 }, { unique: true });
CustomerSchema.index({ storeId: 1, createdAt: -1 });
CustomerSchema.index({ storeId: 1, ordersCount: -1 });
export const Customer = defineModel("Customer", CustomerSchema, { tenant: true });

/* ───────────── Cart ───────────── */
const CartSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    token: { type: String, default: null }, // guest cart cookie token hash
    customerId: { type: oid, default: null },
    items: {
      type: [new Schema({ productId: oid, variantId: oid, qty: { type: Number, min: 1, max: 99 }, addedAt: { type: Date, default: Date.now } }, { _id: false })],
      default: [],
      validate: [(v: unknown[]) => v.length <= 50, "Cart is full"],
    },
    couponCode: { type: String, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);
CartSchema.index({ storeId: 1, token: 1 }, { unique: true, partialFilterExpression: { token: { $type: "string" } } });
CartSchema.index({ storeId: 1, customerId: 1 }, { unique: true, partialFilterExpression: { customerId: { $type: "objectId" } } });
CartSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const Cart = defineModel("Cart", CartSchema, { tenant: true });

/* ───────────── Wishlist ───────────── */
const WishlistSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    customerId: { type: oid, default: null },
    token: { type: String, default: null },
    productIds: { type: [oid], default: [], validate: [(v: unknown[]) => v.length <= 200, "Wishlist is full"] },
  },
  { timestamps: true },
);
WishlistSchema.index({ storeId: 1, customerId: 1 }, { unique: true, partialFilterExpression: { customerId: { $type: "objectId" } } });
WishlistSchema.index({ storeId: 1, token: 1 }, { unique: true, partialFilterExpression: { token: { $type: "string" } } });
export const Wishlist = defineModel("Wishlist", WishlistSchema, { tenant: true });

/* ───────────── Order ───────────── */
export const ORDER_STATUSES = [
  "PLACED", "CONFIRMED", "PROCESSING", "PACKED", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED",
  "CANCELLED", "RETURN_REQUESTED", "RETURN_APPROVED", "RETURN_REJECTED", "RETURNED", "RTO",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const PAYMENT_STATUSES = ["PENDING", "COLLECTED", "FAILED", "REFUND_PENDING", "REFUNDED"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

const OrderItem = new Schema(
  {
    productId: oid,
    variantId: oid,
    name: String,
    variantTitle: String,
    sku: String,
    image: String,
    unitPrice: Number,
    mrp: Number,
    qty: Number,
    lineTotal: Number,
    lineDiscount: { type: Number, default: 0 },
    taxRateBp: { type: Number, default: 0 },
    categoryId: { type: oid, default: null },
  },
  { _id: false },
);
const AddressSnapshot = new Schema(
  { name: String, phone: String, line1: String, line2: String, landmark: String, city: String, state: String, pincode: String, country: String },
  { _id: false },
);
const OrderSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    number: { type: Number, required: true },
    customerId: { type: oid, default: null },
    email: { type: String, required: true, lowercase: true },
    phone: { type: String, required: true },
    shippingAddress: { type: AddressSnapshot, required: true },
    items: { type: [OrderItem], required: true },
    currency: { type: String, default: "INR" },
    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    shippingFee: { type: Number, default: 0 },
    codFee: { type: Number, default: 0 },
    taxIncluded: { type: Number, default: 0 },
    total: { type: Number, required: true },
    couponCode: { type: String, default: null },
    couponId: { type: oid, default: null },
    status: { type: String, enum: ORDER_STATUSES, default: "PLACED" },
    paymentMethod: { type: String, enum: ["COD"], default: "COD" },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "PENDING" },
    inventoryState: { type: String, enum: ["RESERVED", "DEDUCTED", "RELEASED", "RESTOCKED"], default: "RESERVED" },
    fulfillment: {
      carrier: { type: String, default: "" },
      trackingNumber: { type: String, default: "" },
      trackingUrl: { type: String, default: "" },
      shippedAt: Date,
      deliveredAt: Date,
    },
    cancelReason: { type: String, default: null },
    cancelledAt: Date,
    cancelledBy: { type: String, enum: ["CUSTOMER", "MERCHANT", "SYSTEM", null], default: null },
    customerNote: { type: String, default: "", maxlength: 500 },
    adminNotes: {
      type: [new Schema({ body: { type: String, maxlength: 2000 }, authorId: oid, createdAt: { type: Date, default: Date.now } }, { _id: true })],
      default: [],
    },
    accessTokenHash: { type: String, default: null }, // guest order lookup
    idempotencyKey: { type: String, required: true },
    placedAt: { type: Date, default: Date.now },
    isFirstOrder: { type: Boolean, default: false },
  },
  { timestamps: true },
);
OrderSchema.index({ storeId: 1, number: -1 }, { unique: true });
OrderSchema.index({ storeId: 1, idempotencyKey: 1 }, { unique: true });
OrderSchema.index({ storeId: 1, placedAt: -1 });
OrderSchema.index({ storeId: 1, status: 1, placedAt: -1 });
OrderSchema.index({ storeId: 1, customerId: 1, placedAt: -1 });
OrderSchema.index({ storeId: 1, email: 1, placedAt: -1 });
OrderSchema.index({ storeId: 1, paymentStatus: 1 });
OrderSchema.index({ placedAt: -1 }); // platform GMV (crossTenant reporting only)
export const Order = defineModel("Order", OrderSchema, { tenant: true });

const OrderEventSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    orderId: { type: oid, required: true },
    type: { type: String, required: true },
    fromStatus: String,
    toStatus: String,
    note: { type: String, default: "" },
    actorType: { type: String, enum: ["MERCHANT", "CUSTOMER", "SYSTEM"], required: true },
    actorId: { type: oid, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
OrderEventSchema.index({ storeId: 1, orderId: 1, createdAt: 1 });
export const OrderEvent = defineModel("OrderEvent", OrderEventSchema, { tenant: true });

/* ───────────── PaymentRecord (customer → merchant) ───────────── */
const PaymentRecordSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    orderId: { type: oid, required: true },
    method: { type: String, enum: ["COD"], default: "COD" },
    kind: { type: String, enum: ["COLLECTION", "REFUND"], required: true },
    amount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ["COLLECTED", "FAILED", "REFUND_PENDING", "REFUNDED"], required: true },
    reference: { type: String, default: "" },
    recordedBy: { type: oid, default: null },
    occurredAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
PaymentRecordSchema.index({ storeId: 1, orderId: 1 });
PaymentRecordSchema.index({ storeId: 1, occurredAt: -1 });
export const PaymentRecord = defineModel("PaymentRecord", PaymentRecordSchema, { tenant: true });

/* ───────────── Coupon ───────────── */
const CouponSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    description: { type: String, default: "" },
    type: { type: String, enum: ["PERCENT", "FIXED"], required: true },
    value: { type: Number, required: true, min: 0 }, // bp for PERCENT, paise for FIXED
    minSubtotal: { type: Number, default: 0 },
    maxDiscount: { type: Number, default: null },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    usageLimit: { type: Number, default: null },
    usedCount: { type: Number, default: 0 },
    perCustomerLimit: { type: Number, default: null },
    productIds: { type: [oid], default: [] },
    collectionIds: { type: [oid], default: [] },
    firstOrderOnly: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
CouponSchema.index({ storeId: 1, code: 1 }, { unique: true });
export const Coupon = defineModel("Coupon", CouponSchema, { tenant: true });

const CouponRedemptionSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    couponId: { type: oid, required: true },
    orderId: { type: oid, required: true },
    customerKey: { type: String, required: true }, // customerId or normalised email
    amount: { type: Number, required: true },
    voidedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
CouponRedemptionSchema.index({ storeId: 1, couponId: 1, orderId: 1 }, { unique: true });
CouponRedemptionSchema.index({ storeId: 1, couponId: 1, customerKey: 1 });
export const CouponRedemption = defineModel("CouponRedemption", CouponRedemptionSchema, { tenant: true });

/* ───────────── Review ───────────── */
const ReviewSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    productId: { type: oid, required: true },
    customerId: { type: oid, required: true },
    orderId: { type: oid, required: true },
    authorName: { type: String, required: true, maxlength: 80 },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, default: "", maxlength: 120 },
    body: { type: String, default: "", maxlength: 3000 },
    status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "PENDING" },
  },
  { timestamps: true },
);
ReviewSchema.index({ storeId: 1, productId: 1, customerId: 1 }, { unique: true });
ReviewSchema.index({ storeId: 1, productId: 1, status: 1, createdAt: -1 });
ReviewSchema.index({ storeId: 1, status: 1, createdAt: -1 });
export const Review = defineModel("Review", ReviewSchema, { tenant: true });

/* ───────────── ReturnRequest ───────────── */
const ReturnSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    orderId: { type: oid, required: true },
    customerId: { type: oid, default: null },
    reason: { type: String, required: true, maxlength: 1000 },
    status: { type: String, enum: ["REQUESTED", "APPROVED", "REJECTED", "RECEIVED", "CLOSED"], default: "REQUESTED" },
    merchantNote: { type: String, default: "" },
    restocked: { type: Boolean, default: false },
  },
  { timestamps: true },
);
ReturnSchema.index({ storeId: 1, orderId: 1 }, { unique: true });
ReturnSchema.index({ storeId: 1, status: 1, createdAt: -1 });
export const ReturnRequest = defineModel("ReturnRequest", ReturnSchema, { tenant: true });

/* ───────────── StoreSettings ───────────── */
const StoreSettingsSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    business: {
      legalName: { type: String, default: "" },
      gstin: { type: String, default: "" },
      address: { type: AddressSnapshot, default: null },
      supportEmail: { type: String, default: "" },
      supportPhone: { type: String, default: "" },
      whatsapp: { type: String, default: "" },
      invoicePrefix: { type: String, default: "INV" },
    },
    social: {
      instagram: { type: String, default: "" },
      facebook: { type: String, default: "" },
      youtube: { type: String, default: "" },
      x: { type: String, default: "" },
    },
    shipping: {
      flatRate: { type: Number, default: 0 },
      freeAbove: { type: Number, default: null },
      processingDays: { type: Number, default: 2 },
      deliveryDaysMin: { type: Number, default: 3 },
      deliveryDaysMax: { type: Number, default: 7 },
      serviceability: { type: String, enum: ["ALL_INDIA", "PINCODE_PREFIXES", "STATES"], default: "ALL_INDIA" },
      pincodePrefixes: { type: [String], default: [] },
      states: { type: [String], default: [] },
      zones: {
        type: [new Schema({ name: String, states: [String], rate: Number, freeAbove: { type: Number, default: null } }, { _id: true })],
        default: [],
      },
    },
    cod: {
      enabled: { type: Boolean, default: true },
      minOrder: { type: Number, default: 0 },
      maxOrder: { type: Number, default: 5000000 },
      fee: { type: Number, default: 0 },
    },
    checkout: {
      guestCheckout: { type: Boolean, default: true },
      orderNotes: { type: Boolean, default: true },
    },
    returns: {
      enabled: { type: Boolean, default: false },
      windowDays: { type: Number, default: 7 },
    },
    cancellation: {
      customerCanCancelUntil: { type: String, enum: ["PLACED", "CONFIRMED", "PROCESSING", "NEVER"], default: "CONFIRMED" },
    },
    reviews: { enabled: { type: Boolean, default: true }, autoApprove: { type: Boolean, default: false } },
    seo: { title: { type: String, default: "" }, description: { type: String, default: "" } },
    notifications: { orderEmailsToMerchant: { type: Boolean, default: true }, lowStockEmails: { type: Boolean, default: true } },
  },
  { timestamps: true, minimize: false },
);
StoreSettingsSchema.index({ storeId: 1 }, { unique: true });
export const StoreSettings = defineModel("StoreSettings", StoreSettingsSchema, { tenant: true });

/* ───────────── Notification (durable outbox) ───────────── */
const NotificationSchema = new Schema(
  {
    storeId: { type: oid, default: null },
    scope: { type: String, enum: ["PLATFORM", "STORE"], required: true },
    channel: { type: String, enum: ["EMAIL"], default: "EMAIL" },
    event: { type: String, required: true },
    to: { type: String, required: true },
    subject: { type: String, required: true },
    html: { type: String, required: true },
    text: { type: String, default: "" },
    status: { type: String, enum: ["QUEUED", "SENT", "FAILED", "DEV_CAPTURED"], default: "QUEUED" },
    attempts: { type: Number, default: 0 },
    lastError: { type: String, default: null },
    nextAttemptAt: { type: Date, default: Date.now },
    sentAt: { type: Date, default: null },
    providerId: { type: String, default: null },
    dedupeKey: { type: String, default: null },
  },
  { timestamps: true },
);
NotificationSchema.index({ status: 1, nextAttemptAt: 1 });
NotificationSchema.index({ storeId: 1, createdAt: -1 });
NotificationSchema.index({ dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: "string" } } });
export const Notification = defineModel("Notification", NotificationSchema, { tenant: false });

/* ───────────── Merchant in-app notifications ───────────── */
const InboxSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    href: { type: String, default: null },
    readAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
InboxSchema.index({ storeId: 1, createdAt: -1 });
InboxSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });
export const InboxItem = defineModel("InboxItem", InboxSchema, { tenant: true });

/* ───────────── Newsletter subscribers & contact messages ───────────── */
const SubscriberSchema = new Schema(
  { storeId: { type: oid, required: true }, email: { type: String, required: true, lowercase: true, trim: true }, source: { type: String, default: "newsletter" } },
  { timestamps: true },
);
SubscriberSchema.index({ storeId: 1, email: 1 }, { unique: true });
export const NewsletterSubscriber = defineModel("NewsletterSubscriber", SubscriberSchema, { tenant: true });

const ContactMessageSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    name: { type: String, required: true, maxlength: 100 },
    email: { type: String, required: true, maxlength: 254 },
    phone: { type: String, default: "", maxlength: 20 },
    message: { type: String, required: true, maxlength: 3000 },
    status: { type: String, enum: ["NEW", "READ", "ARCHIVED"], default: "NEW" },
  },
  { timestamps: true },
);
ContactMessageSchema.index({ storeId: 1, createdAt: -1 });
export const ContactMessage = defineModel("ContactMessage", ContactMessageSchema, { tenant: true });
