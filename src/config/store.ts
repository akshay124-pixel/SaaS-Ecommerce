export const BUSINESS_CATEGORIES = [
  { value: "fashion", label: "Fashion & apparel" },
  { value: "boutique", label: "Boutique" },
  { value: "footwear", label: "Footwear" },
  { value: "jewelry", label: "Jewelry & accessories" },
  { value: "cosmetics", label: "Beauty & cosmetics" },
  { value: "electronics", label: "Electronics" },
  { value: "furniture", label: "Furniture" },
  { value: "home-decor", label: "Home decor" },
  { value: "gifts", label: "Gifts & crafts" },
  { value: "grocery", label: "Food & grocery" },
  { value: "general", label: "General retail" },
  { value: "other", label: "Other physical products" },
] as const;

export const CURRENCIES = [{ value: "INR", label: "Indian Rupee (₹)" }] as const;
export const COUNTRIES = [{ value: "IN", label: "India" }] as const;
export const TIMEZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "UTC"] as const;

export const INDIAN_STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
] as const;
