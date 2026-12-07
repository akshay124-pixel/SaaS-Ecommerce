import type { Schema, Query, Aggregate } from "mongoose";

/**
 * Defense-in-depth tenant guard.
 *
 * Every tenant-scoped model registers this plugin. Any query, update, delete, count or
 * aggregation that does not constrain `storeId` throws before reaching MongoDB, unless the
 * caller explicitly opts in with `.setOptions(CROSS)` / `.option(CROSS)` (platform-admin reporting
 * and background jobs only). This turns a forgotten filter into a loud failure instead of a
 * cross-tenant data leak.
 */
/** Explicit opt-out marker, sent as the MongoDB `comment` option (visible in profiler logs). */
export const CROSS_TENANT = "cos:cross-tenant";
export const CROSS = { comment: CROSS_TENANT } as const;

export class TenantScopeError extends Error {
  constructor(op: string, model: string) {
    super(`Tenant scope violation: ${op} on ${model} without storeId`);
    this.name = "TenantScopeError";
  }
}

const QUERY_OPS = [
  "find",
  "findOne",
  "findOneAndUpdate",
  "findOneAndDelete",
  "findOneAndReplace",
  "countDocuments",
  "updateOne",
  "updateMany",
  "deleteOne",
  "deleteMany",
  "replaceOne",
  "distinct",
] as const;

function hasStoreScope(filter: Record<string, unknown> | undefined): boolean {
  if (!filter) return false;
  if (filter.storeId !== undefined && filter.storeId !== null) return true;
  const and = filter.$and;
  if (Array.isArray(and)) return and.some((f) => hasStoreScope(f as Record<string, unknown>));
  return false;
}

export function tenantGuardPlugin(schema: Schema) {
  for (const op of QUERY_OPS) {
    schema.pre(op, function (this: Query<unknown, unknown>) {
      const opts = this.getOptions() as { comment?: unknown };
      if (opts.comment === CROSS_TENANT) return;
      if (!hasStoreScope(this.getFilter() as Record<string, unknown>)) {
        throw new TenantScopeError(op, this.model.modelName);
      }
    });
  }
  schema.pre("aggregate", function (this: Aggregate<unknown>) {
    const opts = this.options as { comment?: unknown };
    if (opts?.comment === CROSS_TENANT) return;
    const first = this.pipeline()[0] as { $match?: Record<string, unknown> } | undefined;
    if (!first?.$match || !hasStoreScope(first.$match)) {
      throw new TenantScopeError("aggregate", (this as unknown as { _model: { modelName: string } })._model.modelName);
    }
  });
  schema.pre("validate", function () {
    const doc = this as unknown as { storeId?: unknown; constructor: { modelName: string } };
    if (!doc.storeId) throw new TenantScopeError("save", doc.constructor.modelName);
  });
}
