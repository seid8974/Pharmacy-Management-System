import { z } from "zod";

const stockTransferItemSchema = z.object({
  medicineId: z.uuid("Invalid medicine ID"),
  sourceBatchId: z.uuid("Invalid source batch ID"),
  quantity: z.number().int().positive("Quantity must be greater than zero"),
});

export const createStockTransferSchema = z.object({
  fromBranchId: z.uuid("Invalid source branch ID"),
  toBranchId: z.uuid("Invalid destination branch ID"),
  notes: z.string().trim().optional().nullable(),
  items: z
    .array(stockTransferItemSchema)
    .min(1, "At least one transfer item is required"),
});

export const stockTransferQuerySchema = z.object({
  branchId: z.uuid().optional(),
  status: z
    .enum([
      "REQUESTED",
      "APPROVED",
      "IN_TRANSIT",
      "COMPLETED",
      "REJECTED",
      "CANCELLED",
    ])
    .optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export const stockTransferIdSchema = z.object({
  id: z.uuid("Invalid stock transfer ID"),
});

export const rejectStockTransferSchema = z.object({
  notes: z.string().trim().min(3).max(500),
});

export type CreateStockTransferInput = z.infer<
  typeof createStockTransferSchema
>;

export type StockTransferQueryInput = z.infer<typeof stockTransferQuerySchema>;

export type RejectStockTransferInput = z.infer<
  typeof rejectStockTransferSchema
>;
