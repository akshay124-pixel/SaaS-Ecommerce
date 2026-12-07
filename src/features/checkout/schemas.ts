import { z } from "zod";
import { INDIAN_STATES } from "@/config/store";
import { emailSchema, phoneSchema } from "@/features/auth/schemas";

export const addressSchema = z.object({
  name: z.string().trim().min(2, "Enter the recipient's name").max(100),
  phone: phoneSchema,
  line1: z.string().trim().min(3, "Enter house / street").max(200),
  line2: z.string().trim().max(200).default(""),
  landmark: z.string().trim().max(120).default(""),
  city: z.string().trim().min(2, "Enter city").max(80),
  state: z.enum(INDIAN_STATES, { message: "Choose a state" }),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit PIN code"),
  country: z.literal("IN").default("IN"),
});
export type AddressInput = z.infer<typeof addressSchema>;

export const placeOrderSchema = z.object({
  email: emailSchema,
  address: addressSchema,
  note: z.string().trim().max(500).default(""),
  paymentMethod: z.literal("COD"),
  idempotencyKey: z.string().regex(/^[\w-]{16,64}$/),
  expectedTotal: z.number().int().min(0),
  saveAddress: z.boolean().default(true),
});
export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
