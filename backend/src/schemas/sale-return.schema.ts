import { z } from "zod";

export const createSaleReturnSchema = z.object({
  reason: z.enum([
    "DAMAGED",
    "WRONG_MEDICINE",
    "EXPIRED",
    "CUSTOMER_REQUEST",
    "OTHER",
  ]),
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        saleItemId: z.string().uuid(),
        quantity: z.number().int().positive(),
        restock: z.boolean().default(false),
        notes: z.string().trim().max(500).optional(),
      }),
    )
    .min(1, "At least one return item is required."),
});

export const rejectSaleReturnSchema = z.object({
  notes: z.string().trim().max(500).optional(),
});

export const completeSaleReturnSchema = z.object({
  method: z
    .enum(["CASH", "BANK_TRANSFER", "CARD", "MOBILE_MONEY", "OTHER"])
    .optional(),
  cashSessionId: z.string().uuid().optional(),
  reference: z.string().trim().optional(),
  notes: z.string().trim().max(500).optional(),
});

export type CreateSaleReturnInput = z.infer<typeof createSaleReturnSchema>;

export type RejectSaleReturnInput = z.infer<typeof rejectSaleReturnSchema>;

export type CompleteSaleReturnInput = z.infer<typeof completeSaleReturnSchema>;
