import { optional, z } from "zod";

// Create a schema for creating a purchase
export const purchaseItemSchema = z.object({
  medicineId: z.uuid("Invalid Medicine ID"),
  batchNumber: z.string().trim().min(1, "Batch number is required"),
  expiryDate: z.coerce.date(),
  quantity: z.number().int().positive("Quantity must be greater than zero"),
  unitCost: z.number().positive("Unit cost must be greater than zero"),
  sellingPrice: z.number().positive().optional().nullable(),
});

// Create a schema for creating a purchase
export const createPurchaseSchema = z.object({
  branchId: z.uuid("Invalid Branch ID"),
  supplierId: z.uuid("Invalid Supplier ID"),
  invoiceNumber: z.string().trim().optional().nullable(),
  purchaseDate: z.coerce.date().optional(),
  taxAmount: z.number().nonnegative().optional(),
  discount: z.number().nonnegative().nullable(),
  notes: z.string().trim().optional().nullable(),
  items: z
    .array(purchaseItemSchema)
    .min(1, "A purchase must have at least one item"),
});

// UPDATE PURCHASE
export const updatePurchaseSchema = z.object({
  invoiceNumber: z.string().trim().optional().nullable(),

  purchaseDate: z.coerce.date().optional(),

  taxAmount: z.number().nonnegative().optional(),

  discount: z.number().nonnegative().optional(),

  notes: z.string().trim().optional().nullable(),
});

// ADD PURCHASE PAYMENT
export const createPurchasePaymentSchema = z.object({
  amount: z.number().positive("Payment must be greater than zero"),

  method: z.enum(["CASH", "BANK_TRANSFER", "CARD", "MOBILE_MONEY", "OTHER"]),

  reference: z.string().trim().optional().nullable(),

  notes: z.string().trim().optional().nullable(),
});

export const receivePurchaseSchema = z.object({
  items: z
    .array(
      z.object({
        purchaseItemId: z.uuid("Invalid purchase item ID"),
        quantityToReceive: z
          .number()
          .int()
          .positive("Received quantity must be greater than zero"),
      }),
    )
    .min(1, "At least one purchase item is required"),
});

// TYPES
export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;

export type UpdatePurchaseInput = z.infer<typeof updatePurchaseSchema>;

export type CreatePurchasePaymentInput = z.infer<
  typeof createPurchasePaymentSchema
>;

export type ReceivePurchaseInput = z.infer<typeof receivePurchaseSchema>;
