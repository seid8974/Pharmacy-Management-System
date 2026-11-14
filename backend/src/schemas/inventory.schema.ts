import { z } from "zod";

export const inventoryQuerySchema = z.object({
  branchId: z.uuid("Invalid branch ID").optional(),
  medicineId: z.uuid("Invalid medicine ID").optional(),
});

export const inventoryIdSchema = z.object({
  id: z.uuid("Invalid inventory ID"),
});

export const medicineInventoryParamsSchema = z.object({
  medicineId: z.uuid("Invalid medicine ID"),
});

export type InventoryQueryInput = z.infer<typeof inventoryQuerySchema>;
