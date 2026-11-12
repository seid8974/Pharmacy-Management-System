
import { z } from "zod";

export const createMedicineSchema = z.object({
  sku: z.string().trim().min(3, "SKU must be at least 3 characters"),

  barcode: z.string().trim().optional().nullable(),

  genericName: z.string().trim().min(2, "Generic name is required"),
  brandName: z.string().trim().min(2, "Brand name is required"),
  strength: z.string().trim().min(1, "Strength is required"),
  dosageForm: z.string().trim().min(1, "Dosage form is required"),

  manufacturer: z.string().trim().optional(),
  description: z.string().trim().optional(),

  price: z.coerce.number().positive("Price must be greater than zero"),
  costPrice: z.coerce.number().nonnegative().optional().nullable(),

  packSize: z.string().trim().optional(),
  storageConditions: z.string().trim().optional(),

  prescriptionRequired: z.boolean().optional(),
  isActive: z.boolean().optional(),

  categoryId: z.uuid("Invalid category ID"),
  taxRateId: z.uuid("Invalid tax rate ID").optional().nullable(),
}); 

export const updateMedicineSchema = z.object({
  sku: z.string().trim().min(3).optional(),

  barcode: z.string().trim().optional().nullable(),

  genericName: z.string().trim().min(2).optional(),
  brandName: z.string().trim().min(2).optional(),
  strength: z.string().trim().min(1).optional(),
  dosageForm: z.string().trim().min(1).optional(),

  manufacturer: z.string().trim().optional(),
  description: z.string().trim().optional(),

  price: z.coerce.number().positive().optional(),
  costPrice: z.coerce.number().nonnegative().optional().nullable(),

  packSize: z.string().trim().optional(),
  storageConditions: z.string().trim().optional(),

  prescriptionRequired: z.boolean().optional(),
  isActive: z.boolean().optional(),

  categoryId: z.uuid("Invalid category ID").optional(),
  taxRateId: z.uuid("Invalid tax rate ID").optional().nullable(),
});

export type CreateMedicineInput = z.infer<typeof createMedicineSchema>;

export type UpdateMedicineInput = z.infer<typeof updateMedicineSchema>;
