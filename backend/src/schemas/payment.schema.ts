import { z } from "zod";

export const createPaymentSchema = z.object({
  amount: z.number().positive(),

  method: z.enum([
    "CASH",
    "BANK_TRANSFER",
    "CARD",
    "MOBILE_MONEY",
    "OTHER",
  ]),

  reference: z.string().trim().optional(),
  notes: z.string().trim().max(500).optional(),
  cashSessionId: z.string().uuid().optional(),
});

export type CreatePaymentInput = z.infer<
  typeof createPaymentSchema
>;