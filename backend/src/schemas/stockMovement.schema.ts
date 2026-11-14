import { z } from "zod";

export const stockMovementQuerySchema = z.object({
  branchId: z.uuid("Invalid branch ID").optional(),
  medicineId: z.uuid("Invalid medicine ID").optional(),

  type: z
    .enum([
      "PURCHASE",
      "SALE",
      "TRANSFER_IN",
      "TRANSFER_OUT",
      "RETURN",
      "ADJUSTMENT",
      "DAMAGED",
      "EXPIRED",
    ])
    .optional(),

  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),

  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export const stockMovementIdSchema = z.object({
  id: z.uuid("Invalid stock movement ID"),
});

export const medicineMovementParamsSchema = z.object({
  medicineId: z.uuid("Invalid medicine ID"),
});

export type StockMovementQueryInput = z.infer<typeof stockMovementQuerySchema>;
