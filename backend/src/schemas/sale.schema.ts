import { z } from "zod";

export const createSaleSchema = z.object({
  branchId: z.string().uuid().optional(),

  customerId: z.string().uuid().nullable().optional(),

  items: z.array(
    z.object({
      medicineId: z.string().uuid(),
      quantity: z.number().int().positive(),
      discount: z.number().min(0).default(0),
    }),
  ).min(1),

  discount: z.number().min(0).default(0),

  notes: z.string().trim().max(1000).optional().nullable(),

  payment: z.object({
    amount: z.number().positive(),
    method: z.enum([
      "CASH",
      "BANK_TRANSFER",
      "CARD",
      "MOBILE_MONEY",
      "OTHER",
    ]),
    reference: z.string().trim().optional(),
    cashSessionId: z.string().uuid().optional(),
  }).optional(),
});

export type CreateSaleInput = z.infer<typeof createSaleSchema>;