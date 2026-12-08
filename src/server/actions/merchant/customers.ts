"use server";

import { z } from "zod";
import { merchant } from "./_run";
import { updateCustomerAdmin, setContactMessageStatus } from "@/server/services/customer.service";
import { saveCoupon, deleteCoupon } from "@/server/services/coupon.service";
import { moderateReview } from "@/server/services/review.service";

const id = z.string().regex(/^[a-f0-9]{24}$/);

export async function updateCustomerAdminAction(storeId: string, customerId: string, input: unknown) {
  return merchant(storeId, "customers.edit", (ctx) => updateCustomerAdmin(ctx, id.parse(customerId), input));
}
export async function setMessageStatusAction(storeId: string, messageId: string, status: string) {
  return merchant(storeId, "customers.edit", (ctx) => setContactMessageStatus(ctx, id.parse(messageId), z.enum(["NEW", "READ", "ARCHIVED"]).parse(status)));
}
export async function saveCouponAction(storeId: string, couponId: string | null, input: unknown) {
  return merchant(storeId, "discounts.edit", (ctx) => saveCoupon(ctx, id.nullable().parse(couponId), input));
}
export async function deleteCouponAction(storeId: string, couponId: string) {
  return merchant(storeId, "discounts.edit", (ctx) => deleteCoupon(ctx, id.parse(couponId)));
}
export async function moderateReviewAction(storeId: string, reviewId: string, status: string) {
  return merchant(storeId, "reviews.manage", (ctx) => moderateReview(ctx, id.parse(reviewId), z.enum(["APPROVED", "REJECTED"]).parse(status)));
}
