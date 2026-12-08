"use server";

import { z } from "zod";
import { merchant } from "./_run";
import { updateOrderStatus, recordCodCollection, markCodFailed, recordRefund, receiveReturnedGoods, addOrderNote, decideReturn } from "@/server/services/order.service";

const id = z.string().regex(/^[a-f0-9]{24}$/);

export async function updateOrderStatusAction(storeId: string, orderId: string, input: unknown) {
  return merchant(storeId, "orders.edit", (ctx) => updateOrderStatus(ctx, id.parse(orderId), input));
}
export async function recordCodAction(storeId: string, orderId: string, input: unknown) {
  return merchant(storeId, "orders.edit", (ctx) => recordCodCollection(ctx, id.parse(orderId), input));
}
export async function markCodFailedAction(storeId: string, orderId: string, note: string) {
  return merchant(storeId, "orders.edit", (ctx) => markCodFailed(ctx, id.parse(orderId), String(note ?? "")));
}
export async function recordRefundAction(storeId: string, orderId: string, input: unknown) {
  return merchant(storeId, "orders.edit", (ctx) => recordRefund(ctx, id.parse(orderId), input));
}
export async function receiveReturnAction(storeId: string, orderId: string, restock: boolean) {
  return merchant(storeId, "orders.edit", (ctx) => receiveReturnedGoods(ctx, id.parse(orderId), { restock: restock === true }));
}
export async function addOrderNoteAction(storeId: string, orderId: string, body: string) {
  return merchant(storeId, "orders.edit", (ctx) => addOrderNote(ctx, id.parse(orderId), String(body ?? "")));
}
export async function decideReturnAction(storeId: string, orderId: string, approve: boolean, note: string) {
  return merchant(storeId, "orders.edit", (ctx) => decideReturn(ctx, id.parse(orderId), approve === true, String(note ?? "").slice(0, 500)));
}
