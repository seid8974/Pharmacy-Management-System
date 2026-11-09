
import { z } from "zod";

export const createMedicineSchema = z.object({
  sku: z.string().min(2, "SKU must be at least 2 characters"),
  barcode: z.string().optional().nullable(),

  genericName: z.string().min(2, "Generic name is required"),
  brandName: z.string().min(2, "Brand name is required"),
  strength: z.string().min(1, "Strength is required"),
  dosageForm: z.string().min(1, "Dosage form is required"),

  manufacturer: z.string().optional(),
  description: z.string().optional(),

  price: z.coerce.number().positive("Price must be greater than zero"),
  costPrice: z.coerce.number().positive().optional().nullable(),

  packSize: z.string().optional(),
  storageConditions: z.string().optional(),

  prescriptionRequired: z.boolean().optional(),
  corporationId: z.string().uuid("Invalid corporation ID"),
  categoryId: z.string().uuid("Invalid category ID"),
});

export const updateMedicineSchema = z.object({
  sku: z.string().min(2).optional(),
  barcode: z.string().optional().nullable(),

  genericName: z.string().min(2).optional(),
  brandName: z.string().min(2).optional(),
  strength: z.string().min(1).optional(),
  dosageForm: z.string().min(1).optional(),

  manufacturer: z.string().optional(),
  description: z.string().optional(),

  price: z.coerce.number().positive().optional(),
  costPrice: z.coerce.number().positive().optional().nullable(),

  packSize: z.string().optional(),
  storageConditions: z.string().optional(),

  prescriptionRequired: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export type CreateMedicineInput = z.infer<
  typeof createMedicineSchema
>;

export type UpdateMedicineInput = z.infer<
  typeof updateMedicineSchema
>;
