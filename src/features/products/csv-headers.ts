/** Product CSV columns (shared by the import/export service and the import dialog). */
export const PRODUCT_CSV_HEADERS_PUBLIC = [
  "handle", "name", "status", "category", "vendor", "tags", "description",
  "option1_name", "option1_value", "option2_name", "option2_value", "option3_name", "option3_value",
  "sku", "price", "mrp", "cost", "stock", "image_url",
] as const;
