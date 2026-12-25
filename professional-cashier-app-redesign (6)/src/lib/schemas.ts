import { z } from "zod";

export const money = z.number().int().min(0).max(1_000_000_000);
export const image = z
  .string()
  .max(1_500_000)
  .regex(/^(data:image\/(png|jpeg|webp);base64,|\/images\/)/)
  .nullable();

export const productBody = z.object({
  name: z.string().trim().min(1).max(100),
  price: money.min(1),
  category: z.string().trim().min(1).max(40),
  image,
});

export const orderBody = z.object({
  ref: z.string().min(8).max(80),
  items: z
    .array(z.object({ productId: z.number().int().positive(), qty: z.number().int().min(1).max(9999) }))
    .min(1)
    .max(200),
  customer: z.string().trim().max(80),
  note: z.string().trim().max(300),
  discount: money,
  queue: z.boolean(),
  pay: z.object({ method: z.enum(["Cash", "QRIS", "E-Wallet"]), received: money }).nullable(),
});
export type OrderInput = z.infer<typeof orderBody>;

export const orderAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pay"), method: z.enum(["Cash", "QRIS", "E-Wallet"]), received: money }),
  z.object({ action: z.literal("done") }),
  z.object({ action: z.literal("cancel") }),
]);
export type OrderAction = z.infer<typeof orderAction>;

export const consignmentBody = z
  .object({
    shop: z.string().trim().min(1).max(100),
    wa: z.string().trim().max(30),
    product: z.string().trim().min(1).max(100),
    price: money.min(1),
    qty: z.number().int().min(1).max(100_000),
  })
  .refine((v) => v.price * v.qty <= 2_000_000_000, "Nilai titipan terlalu besar.");

export const consignmentPatch = z.object({ returned: z.number().int().min(0), settle: z.boolean() });

export const settingsBody = z.object({
  name: z.string().trim().min(1).max(60),
  address: z.string().trim().max(160),
  phone: z.string().trim().max(40),
  footer: z.string().trim().max(160),
  qrisImage: image,
});

/** Pesan galat validasi yang bisa ditampilkan ke kasir. */
export function zodMessage(e: z.ZodError) {
  const custom = e.issues.find((i) => i.code === "custom");
  return custom?.message ?? "Data belum lengkap atau tidak valid.";
}

export const shiftOpenBody = z.object({ openingCash: money, note: z.string().trim().max(200) });
export const shiftCloseBody = z.object({ countedCash: money, note: z.string().trim().max(200) });
export const expenseBody = z.object({
  amount: money.min(1),
  note: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(40),
});
export const stockBody = z.object({
  name: z.string().trim().min(1).max(60),
  unit: z.string().trim().min(1).max(20),
  qty: z.number().int().min(0).max(10_000_000),
  minQty: z.number().int().min(0).max(10_000_000),
});
export const stockAdjustBody = z.object({
  qty: z.number().int().min(0).max(10_000_000),
  minQty: z.number().int().min(0).max(10_000_000),
});
export const recipeBody = z.object({
  stockItemId: z.number().int().positive(),
  qtyPer: z.number().int().min(1).max(10_000_000),
});
export const loginBody = z.object({ pin: z.string().regex(/^\d{4,12}$/, "PIN harus 4-12 angka.") });
export const pinBody = z.object({
  current: z.string().regex(/^\d{4,12}$/, "PIN lama harus 4-12 angka."),
  next: z.string().regex(/^\d{4,12}$/, "PIN baru harus 4-12 angka."),
});
