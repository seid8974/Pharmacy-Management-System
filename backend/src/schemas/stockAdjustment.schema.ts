import { z } from "zod";

const stockAdjustmentItemSchema = z.object({
  medicineId: z.uuid("Invalid medicine ID"),
  batchId: z.uuid("Invalid batch ID"),
  actualQuantity: z
    .number()
    .int()
    .nonnegative("Actual quantity cannot be negative"),
  notes: z.string().trim().optional().nullable(),
});

export const createStockAdjustmentSchema = z.object({
  branchId: z.uuid("Invalid branch ID"),
  reason: z.string().trim().min(3).max(200),
  notes: z.string().trim().optional().nullable(),
  items: z
    .array(stockAdjustmentItemSchema)
    .min(1, "At least one adjustment item is required"),
});

export const stockAdjustmentQuerySchema = z.object({
  branchId: z.uuid("Invalid branch ID").optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export const stockAdjustmentIdSchema = z.object({
  id: z.uuid("Invalid stock adjustment ID"),
});

export type CreateStockAdjustmentInput = z.infer<
  typeof createStockAdjustmentSchema
>;

export type StockAdjustmentQueryInput = z.infer<
  typeof stockAdjustmentQuerySchema
>;
