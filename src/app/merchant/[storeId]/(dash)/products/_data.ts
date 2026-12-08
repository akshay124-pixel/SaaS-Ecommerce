import "server-only";
import { listCategories, listCollections } from "@/server/services/catalog.service";
import type { MerchantCtx } from "@/server/context";

export async function pickerData(ctx: MerchantCtx) {
  const [cats, cols] = await Promise.all([listCategories(ctx), listCollections(ctx)]);
  return {
    categories: cats.map((c) => ({ id: c.id, name: c.name, parentId: c.parentId ? String(c.parentId) : null })),
    collections: cols.filter((c) => c.type === "MANUAL").map((c) => ({ id: c.id, name: c.name })),
  };
}
