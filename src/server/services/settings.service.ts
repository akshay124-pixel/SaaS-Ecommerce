import "server-only";
import { AppError } from "@/lib/errors";
import { invalidateTenant } from "@/lib/cache";
import { StoreSettings } from "@/models";
import { businessSettingsSchema, socialSettingsSchema, shippingSettingsSchema, codSettingsSchema, checkoutSettingsSchema, seoSettingsSchema } from "@/features/stores/settings-schemas";
import { assertPermission, type MerchantCtx } from "@/server/context";
import { audit } from "@/server/audit";

export async function getSettings(ctx: MerchantCtx) {
  assertPermission(ctx, "store.view");
  const s = await StoreSettings.findOne({ storeId: ctx.storeOid }).lean();
  if (!s) throw new AppError("NOT_FOUND", "Settings not found");
  return s;
}

type Section = "business" | "social" | "shipping" | "cod" | "checkout" | "seo";

export async function updateSettings(ctx: MerchantCtx, section: Section, raw: unknown) {
  assertPermission(ctx, "store.settings");
  let set: Record<string, unknown>;
  switch (section) {
    case "business": {
      const v = businessSettingsSchema.parse(raw);
      set = Object.fromEntries(Object.entries(v).map(([k, val]) => [`business.${k}`, val]));
      break;
    }
    case "social":
      set = { social: socialSettingsSchema.parse(raw) };
      break;
    case "shipping":
      set = { shipping: shippingSettingsSchema.parse(raw) };
      break;
    case "cod":
      set = { cod: codSettingsSchema.parse(raw) };
      break;
    case "checkout": {
      const v = checkoutSettingsSchema.parse(raw);
      set = {
        "checkout.guestCheckout": v.guestCheckout,
        "checkout.orderNotes": v.orderNotes,
        "returns.enabled": v.returnsEnabled,
        "returns.windowDays": v.returnWindowDays,
        "cancellation.customerCanCancelUntil": v.customerCanCancelUntil,
        "reviews.enabled": v.reviewsEnabled,
        "reviews.autoApprove": v.reviewsAutoApprove,
        "notifications.orderEmailsToMerchant": v.orderEmailsToMerchant,
        "notifications.lowStockEmails": v.lowStockEmails,
      };
      break;
    }
    case "seo":
      set = { seo: seoSettingsSchema.parse(raw) };
      break;
    default:
      throw new AppError("BAD_REQUEST", "Unknown settings section");
  }
  await StoreSettings.updateOne({ storeId: ctx.storeOid }, { $set: set });
  await invalidateTenant(ctx.storeId);
  await audit({ storeId: ctx.storeId, actorId: ctx.userId, actorType: "MERCHANT", action: `settings.${section}_updated` });
}
