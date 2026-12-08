/** Per-store cookie carrying a signed draft-preview token (see site.service createPreviewToken). */
export const previewCookieName = (storeId: string) => `cos_pv_${storeId}`;
