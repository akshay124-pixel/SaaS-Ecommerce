import mongoose, { Schema, type Model } from "mongoose";
import { tenantGuardPlugin } from "@/lib/db/tenant-plugin";

/** Registers a model once (safe across dev hot reloads). Tenant models get the tenant guard. */
export function defineModel<T>(name: string, schema: Schema<T>, opts: { tenant: boolean }): Model<T> {
  if (opts.tenant) schema.plugin(tenantGuardPlugin);
  return (mongoose.models[name] as Model<T>) ?? mongoose.model<T>(name, schema);
}

export const oid = Schema.Types.ObjectId;
export { Schema };
