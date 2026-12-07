import { Schema, defineModel, oid } from "./_define";

/**
 * Website content is configuration-only JSON validated by the section registry (Zod).
 * - SiteDraft: the single editable working copy per store (optimistic `revision`).
 * - SiteRevision: saved draft checkpoints (version history; restore into draft).
 * - PublishedVersion: immutable snapshots; Store.activeVersionId points at the live one.
 */
const SiteDraftSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    revision: { type: Number, default: 1 },
    themeId: { type: String, required: true },
    themeSettings: { type: Schema.Types.Mixed, default: {} },
    globals: { type: Schema.Types.Mixed, default: {} },
    navigation: { type: Schema.Types.Mixed, default: { header: [], footer: [] } },
    pages: { type: [Schema.Types.Mixed], default: [] },
    updatedBy: { type: oid, default: null },
    lastPublishedRevision: { type: Number, default: 0 },
  },
  { timestamps: true, minimize: false },
);
SiteDraftSchema.index({ storeId: 1 }, { unique: true });
export const SiteDraft = defineModel("SiteDraft", SiteDraftSchema, { tenant: true });

const SiteRevisionSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    label: { type: String, default: "Saved draft", maxlength: 120 },
    draftRevision: Number,
    snapshot: { type: Schema.Types.Mixed, required: true },
    createdBy: { type: oid, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false },
);
SiteRevisionSchema.index({ storeId: 1, createdAt: -1 });
export const SiteRevision = defineModel("SiteRevision", SiteRevisionSchema, { tenant: true });

const PublishedVersionSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    version: { type: Number, required: true },
    snapshot: { type: Schema.Types.Mixed, required: true },
    publishedBy: { type: oid, required: true },
    note: { type: String, default: "" },
    sourceDraftRevision: Number,
    restoredFromVersion: { type: Number, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false },
);
PublishedVersionSchema.index({ storeId: 1, version: -1 }, { unique: true });
// Immutable: block updates at the model layer.
for (const op of ["updateOne", "updateMany", "findOneAndUpdate", "replaceOne"] as const) {
  PublishedVersionSchema.pre(op, function () {
    throw new Error("PublishedVersion is immutable");
  });
}
export const PublishedVersion = defineModel("PublishedVersion", PublishedVersionSchema, { tenant: true });

/* ───────────── MediaAsset ───────────── */
const MediaAssetSchema = new Schema(
  {
    storeId: { type: oid, required: true },
    provider: { type: String, enum: ["cloudinary", "local"], required: true },
    key: { type: String, required: true }, // provider public id / storage key (always under the store's folder)
    url: { type: String, required: true },
    format: String,
    mime: String,
    bytes: { type: Number, required: true },
    width: Number,
    height: Number,
    alt: { type: String, default: "", maxlength: 300 },
    folder: { type: String, default: "general", maxlength: 60 },
    originalName: { type: String, default: "", maxlength: 200 },
    uploadedBy: { type: oid, default: null },
  },
  { timestamps: true },
);
MediaAssetSchema.index({ storeId: 1, createdAt: -1 });
MediaAssetSchema.index({ storeId: 1, folder: 1, createdAt: -1 });
MediaAssetSchema.index({ storeId: 1, key: 1 }, { unique: true });
export const MediaAsset = defineModel("MediaAsset", MediaAssetSchema, { tenant: true });
