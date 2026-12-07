import { Schema, defineModel, oid } from "./_define";
import { STORE_ROLES } from "@/config/permissions";

/* ───────────── PlatformUser ───────────── */
const UserSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    passwordHash: { type: String, required: true, select: false },
    emailVerifiedAt: { type: Date, default: null },
    platformRole: { type: String, enum: ["SUPER_ADMIN", null], default: null },
    status: { type: String, enum: ["ACTIVE", "SUSPENDED"], default: "ACTIVE" },
    failedLogins: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    lastStoreId: { type: oid, default: null },
  },
  { timestamps: true },
);
UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ createdAt: -1 });
export const User = defineModel("User", UserSchema, { tenant: false });

/* ───────────── Session (platform users & storefront customers) ───────────── */
const SessionSchema = new Schema(
  {
    tokenHash: { type: String, required: true },
    kind: { type: String, enum: ["platform", "customer"], required: true },
    userId: { type: oid, default: null },
    customerId: { type: oid, default: null },
    storeId: { type: oid, default: null },
    expiresAt: { type: Date, required: true },
    ip: String,
    userAgent: String,
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
SessionSchema.index({ tokenHash: 1 }, { unique: true });
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
SessionSchema.index({ userId: 1 });
SessionSchema.index({ customerId: 1 });
export const Session = defineModel("Session", SessionSchema, { tenant: false });

/* ───────────── One-time tokens (verification, reset) ───────────── */
const AuthTokenSchema = new Schema(
  {
    tokenHash: { type: String, required: true },
    purpose: { type: String, enum: ["VERIFY_EMAIL", "RESET_PASSWORD", "CUSTOMER_RESET_PASSWORD"], required: true },
    userId: { type: oid, default: null },
    customerId: { type: oid, default: null },
    storeId: { type: oid, default: null },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
AuthTokenSchema.index({ tokenHash: 1 }, { unique: true });
AuthTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const AuthToken = defineModel("AuthToken", AuthTokenSchema, { tenant: false });

/* ───────────── Store ───────────── */
export const STORE_STATUSES = ["DRAFT", "PUBLISHED", "UNPUBLISHED", "SUSPENDED", "ARCHIVED"] as const;
export type StoreStatus = (typeof STORE_STATUSES)[number];

const MediaRef = new Schema({ url: String, assetId: { type: oid, default: null } }, { _id: false });

const StoreSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    category: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, default: "" },
    country: { type: String, default: "IN" },
    currency: { type: String, default: "INR" },
    timezone: { type: String, default: "Asia/Kolkata" },
    description: { type: String, default: "", maxlength: 500 },
    logo: { type: MediaRef, default: null },
    favicon: { type: MediaRef, default: null },
    status: { type: String, enum: STORE_STATUSES, default: "DRAFT" },
    statusBeforeSuspension: { type: String, enum: [...STORE_STATUSES, null], default: null },
    suspendedReason: { type: String, default: null },
    ownerId: { type: oid, required: true },
    themeId: { type: String, default: "minimal" },
    activeVersionId: { type: oid, default: null },
    activeVersionNumber: { type: Number, default: 0 },
    publishedAt: { type: Date, default: null },
    onboarding: {
      completedSteps: { type: [String], default: [] },
      completedAt: { type: Date, default: null },
    },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);
StoreSchema.index({ slug: 1 }, { unique: true });
StoreSchema.index({ ownerId: 1 });
StoreSchema.index({ status: 1, createdAt: -1 });
StoreSchema.index({ name: "text", slug: "text" });
export const Store = defineModel("Store", StoreSchema, { tenant: false });

/* ───────────── StoreMembership ───────────── */
const MembershipSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    userId: { type: oid, required: true },
    role: { type: String, enum: STORE_ROLES, required: true },
    status: { type: String, enum: ["ACTIVE", "REVOKED"], default: "ACTIVE" },
    invitedBy: { type: oid, default: null },
  },
  { timestamps: true },
);
MembershipSchema.index({ storeId: 1, userId: 1 }, { unique: true });
MembershipSchema.index({ userId: 1, status: 1 });
export const StoreMembership = defineModel("StoreMembership", MembershipSchema, { tenant: false });

/* ───────────── MerchantInvitation ───────────── */
const InvitationSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: STORE_ROLES, required: true },
    tokenHash: { type: String, required: true },
    status: { type: String, enum: ["PENDING", "ACCEPTED", "REVOKED", "EXPIRED"], default: "PENDING" },
    invitedBy: { type: oid, required: true },
    expiresAt: { type: Date, required: true },
    acceptedBy: { type: oid, default: null },
  },
  { timestamps: true },
);
InvitationSchema.index({ tokenHash: 1 }, { unique: true });
InvitationSchema.index({ storeId: 1, email: 1, status: 1 });
export const MerchantInvitation = defineModel("MerchantInvitation", InvitationSchema, { tenant: true });

/* ───────────── PlatformSettings (singleton) ───────────── */
const PlatformSettingsSchema = new Schema(
  {
    key: { type: String, default: "platform" },
    brandName: { type: String, default: "CommerceOS" },
    supportEmail: { type: String, default: "" },
    supportPhone: { type: String, default: "" },
    defaultCurrency: { type: String, default: "INR" },
    trialDays: { type: Number, default: 14, min: 0, max: 90 },
    graceDays: { type: Number, default: 7, min: 0, max: 30 },
    registrationOpen: { type: Boolean, default: true },
    maintenanceNotice: { type: String, default: "" },
    announcement: { type: String, default: "" },
    featureFlags: { type: Map, of: Boolean, default: {} },
  },
  { timestamps: true },
);
PlatformSettingsSchema.index({ key: 1 }, { unique: true });
export const PlatformSettings = defineModel("PlatformSettings", PlatformSettingsSchema, { tenant: false });

/* ───────────── Plan ───────────── */
const PlanSchema = new Schema(
  {
    code: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, required: true },
    description: { type: String, default: "" },
    priceMonthly: { type: Number, required: true, min: 0 }, // paise
    currency: { type: String, default: "INR" },
    status: { type: String, enum: ["ACTIVE", "ARCHIVED"], default: "ACTIVE" },
    sortOrder: { type: Number, default: 0 },
    isDefaultTrialPlan: { type: Boolean, default: false },
    features: {
      customDomain: { type: Boolean, default: false },
      premiumThemes: { type: Boolean, default: false },
      advancedAnalytics: { type: Boolean, default: false },
      advancedBuilder: { type: Boolean, default: false },
      staffAccounts: { type: Boolean, default: false },
      csvImport: { type: Boolean, default: true },
    },
    limits: {
      products: { type: Number, default: 50 },
      staff: { type: Number, default: 0 },
      storageMb: { type: Number, default: 500 },
      pages: { type: Number, default: 10 },
    },
    version: { type: Number, default: 1 },
  },
  { timestamps: true },
);
PlanSchema.index({ code: 1 }, { unique: true });
export const Plan = defineModel("Plan", PlanSchema, { tenant: false });

/* ───────────── Subscription (merchant → CommerceOS) ───────────── */
export const SUBSCRIPTION_STATUSES = ["TRIALING", "ACTIVE", "PAST_DUE", "EXPIRED", "CANCELLED", "SUSPENDED"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

const PlanSnapshot = new Schema(
  {
    planId: oid,
    code: String,
    name: String,
    priceMonthly: Number,
    features: Schema.Types.Mixed,
    limits: Schema.Types.Mixed,
    version: Number,
  },
  { _id: false },
);

const SubscriptionSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    plan: { type: PlanSnapshot, required: true },
    status: { type: String, enum: SUBSCRIPTION_STATUSES, required: true },
    trialEndsAt: { type: Date, default: null },
    currentPeriodStart: { type: Date, default: null },
    currentPeriodEnd: { type: Date, default: null },
    graceEndsAt: { type: Date, default: null },
    cancelAtPeriodEnd: { type: Boolean, default: false },
    pendingChange: {
      type: new Schema(
        { planId: oid, planCode: String, kind: { type: String, enum: ["UPGRADE", "DOWNGRADE"] }, requestedAt: Date, requestedBy: oid, note: String },
        { _id: false },
      ),
      default: null,
    },
    provider: { type: String, enum: ["MANUAL"], default: "MANUAL" },
  },
  { timestamps: true },
);
SubscriptionSchema.index({ storeId: 1 }, { unique: true });
SubscriptionSchema.index({ status: 1, currentPeriodEnd: 1 });
SubscriptionSchema.index({ status: 1, trialEndsAt: 1 });
export const Subscription = defineModel("Subscription", SubscriptionSchema, { tenant: true });

const SubscriptionEventSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    type: { type: String, required: true },
    fromStatus: String,
    toStatus: String,
    planCode: String,
    actorId: { type: oid, default: null },
    note: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
SubscriptionEventSchema.index({ storeId: 1, createdAt: -1 });
export const SubscriptionEvent = defineModel("SubscriptionEvent", SubscriptionEventSchema, { tenant: true });

/* ───────────── BillingRecord (SaaS revenue — never merchant order revenue) ───────────── */
const BillingRecordSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    planCode: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "INR" },
    method: { type: String, enum: ["OFFLINE_BANK", "OFFLINE_UPI", "OFFLINE_CASH", "OFFLINE_OTHER"], required: true },
    reference: { type: String, required: true, maxlength: 120 },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    status: { type: String, enum: ["RECORDED", "VOID"], default: "RECORDED" },
    recordedBy: { type: oid, required: true },
    note: { type: String, default: "" },
  },
  { timestamps: true },
);
BillingRecordSchema.index({ storeId: 1, createdAt: -1 });
BillingRecordSchema.index({ createdAt: -1 });
BillingRecordSchema.index({ storeId: 1, reference: 1 }, { unique: true });
export const BillingRecord = defineModel("BillingRecord", BillingRecordSchema, { tenant: true });

/* ───────────── StoreUsage (atomic quota counters) ───────────── */
const StoreUsageSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    products: { type: Number, default: 0, min: 0 },
    staff: { type: Number, default: 0, min: 0 },
    storageBytes: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);
StoreUsageSchema.index({ storeId: 1 }, { unique: true });
export const StoreUsage = defineModel("StoreUsage", StoreUsageSchema, { tenant: true });

/* ───────────── DomainMapping ───────────── */
const DomainSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    hostname: { type: String, required: true, lowercase: true, trim: true },
    type: { type: String, enum: ["CUSTOM"], default: "CUSTOM" },
    status: { type: String, enum: ["PENDING", "VERIFIED", "FAILED", "REMOVED"], default: "PENDING" },
    verificationToken: { type: String, required: true },
    verifiedAt: { type: Date, default: null },
    lastCheckedAt: { type: Date, default: null },
    lastCheckError: { type: String, default: null },
    isPrimary: { type: Boolean, default: false },
    providerStatus: { type: String, default: "NOT_CONFIGURED" }, // hosting provider registration status
    sslStatus: { type: String, enum: ["UNKNOWN", "PENDING", "ACTIVE"], default: "UNKNOWN" },
  },
  { timestamps: true },
);
// A hostname can be actively claimed by only one store (prevents domain takeover).
DomainSchema.index({ hostname: 1 }, { unique: true, partialFilterExpression: { status: { $in: ["PENDING", "VERIFIED", "FAILED"] } } });
DomainSchema.index({ storeId: 1 });
export const DomainMapping = defineModel("DomainMapping", DomainSchema, { tenant: true });

/* ───────────── SupportTicket ───────────── */
const TicketMessage = new Schema(
  { authorId: oid, authorType: { type: String, enum: ["MERCHANT", "PLATFORM"] }, body: { type: String, maxlength: 5000 }, createdAt: { type: Date, default: Date.now } },
  { _id: true },
);
const SupportTicketSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    openedBy: { type: oid, required: true },
    subject: { type: String, required: true, maxlength: 160 },
    status: { type: String, enum: ["OPEN", "PENDING", "RESOLVED", "CLOSED"], default: "OPEN" },
    priority: { type: String, enum: ["LOW", "NORMAL", "HIGH"], default: "NORMAL" },
    messages: { type: [TicketMessage], default: [], validate: [(v: unknown[]) => v.length <= 200, "Too many messages"] },
    adminNotes: { type: String, default: "", maxlength: 5000 },
  },
  { timestamps: true },
);
SupportTicketSchema.index({ storeId: 1, createdAt: -1 });
SupportTicketSchema.index({ status: 1, updatedAt: -1 });
export const SupportTicket = defineModel("SupportTicket", SupportTicketSchema, { tenant: true });

/* ───────────── AuditLog ───────────── */
const AuditSchema = new Schema(
  {
    storeId: { type: oid, default: null },
    category: { type: String, enum: ["STORE", "PLATFORM", "SECURITY"], default: "STORE" },
    actorId: { type: oid, default: null },
    actorType: { type: String, enum: ["MERCHANT", "PLATFORM_ADMIN", "CUSTOMER", "SYSTEM", "ANONYMOUS"], required: true },
    action: { type: String, required: true },
    targetType: { type: String, default: null },
    targetId: { type: String, default: null },
    reason: { type: String, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
    ip: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
AuditSchema.index({ storeId: 1, createdAt: -1 });
AuditSchema.index({ category: 1, createdAt: -1 });
AuditSchema.index({ action: 1, createdAt: -1 });
export const AuditLog = defineModel("AuditLog", AuditSchema, { tenant: false });

/* ───────────── ThemeDefinition (platform availability of code-registered themes) ───────────── */
const ThemeDefSchema = new Schema(
  {
    themeId: { type: String, required: true },
    enabled: { type: Boolean, default: true },
    premium: { type: Boolean, default: false },
    deprecated: { type: Boolean, default: false },
    version: { type: Number, default: 1 },
  },
  { timestamps: true },
);
ThemeDefSchema.index({ themeId: 1 }, { unique: true });
export const ThemeDefinition = defineModel("ThemeDefinition", ThemeDefSchema, { tenant: false });

/* ───────────── Counter (per-store sequences) ───────────── */
const CounterSchema = new Schema({ storeId: { type: oid, required: true }, name: { type: String, required: true }, seq: { type: Number, default: 0 } });
CounterSchema.index({ storeId: 1, name: 1 }, { unique: true });
export const Counter = defineModel("Counter", CounterSchema, { tenant: true });
