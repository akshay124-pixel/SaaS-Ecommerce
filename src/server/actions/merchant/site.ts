"use server";

import { z } from "zod";
import { merchant, merchantRead } from "./_run";
import { completeOnboardingStep } from "@/server/services/store.service";
import { saveDraft, createCheckpoint, listHistory, restoreIntoDraft, rollbackTo, changeTheme, createPage, updatePageMeta, duplicatePage, deletePage, saveNavigation, createPreviewToken, getDraft } from "@/server/services/site.service";

const pageId = z.string().min(1).max(40);

/** Builder autosave/save. Uses merchantRead so the editor isn't re-rendered under the user. */
export async function saveDraftAction(storeId: string, input: unknown) {
  return merchantRead(storeId, "builder.edit", (ctx) => saveDraft(ctx, input));
}
export async function getDraftAction(storeId: string) {
  return merchantRead(storeId, "builder.edit", (ctx) => getDraft(ctx));
}
export async function createCheckpointAction(storeId: string, label: string) {
  return merchantRead(storeId, "builder.edit", (ctx) => createCheckpoint(ctx, z.string().trim().min(1).max(80).parse(label)));
}
export async function listHistoryAction(storeId: string) {
  return merchantRead(storeId, "store.view", (ctx) => listHistory(ctx));
}
export async function restoreIntoDraftAction(storeId: string, kind: string, id: string) {
  return merchant(storeId, "builder.edit", (ctx) => restoreIntoDraft(ctx, { kind: z.enum(["checkpoint", "version"]).parse(kind), id: String(id) }));
}
export async function rollbackAction(storeId: string, version: number) {
  return merchant(storeId, "store.publish", (ctx) => rollbackTo(ctx, z.number().int().min(1).parse(version)));
}
export async function changeThemeAction(storeId: string, themeId: string, applyTemplate: boolean) {
  return merchant(storeId, "builder.edit", async (ctx) => {
    await changeTheme(ctx, z.string().max(40).parse(themeId), { applyTemplate: applyTemplate === true });
    await completeOnboardingStep(ctx, "theme");
  });
}
export async function createPageAction(storeId: string, input: unknown) {
  return merchant(storeId, "builder.edit", (ctx) => createPage(ctx, input));
}
export async function updatePageMetaAction(storeId: string, id: string, input: unknown) {
  return merchant(storeId, "builder.edit", (ctx) => updatePageMeta(ctx, pageId.parse(id), input));
}
export async function duplicatePageAction(storeId: string, id: string) {
  return merchant(storeId, "builder.edit", (ctx) => duplicatePage(ctx, pageId.parse(id)));
}
export async function deletePageAction(storeId: string, id: string) {
  return merchant(storeId, "builder.edit", (ctx) => deletePage(ctx, pageId.parse(id)));
}
export async function saveNavigationAction(storeId: string, input: unknown) {
  return merchant(storeId, "builder.edit", (ctx) => saveNavigation(ctx, input));
}
export async function previewTokenAction(storeId: string) {
  return merchantRead(storeId, "builder.edit", (ctx) => createPreviewToken(ctx, 24));
}
