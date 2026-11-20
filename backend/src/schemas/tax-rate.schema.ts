import { z } from "zod";

export const createTaxRateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(2).max(30),
  rate: z.coerce.number().min(0).max(100),
  description: z.string().trim().max(500).optional().nullable(),
  isDefault: z.boolean().optional(),
});

export const updateTaxRateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  code: z.string().trim().min(2).max(30).optional(),
  rate: z.coerce.number().min(0).max(100).optional(),
  description: z.string().trim().max(500).optional().nullable(),
}).refine((data) => Object.keys(data).length > 0, {
  message: "Provide at least one field to update.",
});

export const updateTaxRateStatusSchema = z.object({
  isActive: z.boolean(),
});

export type CreateTaxRateInput = z.infer<typeof createTaxRateSchema>;
export type UpdateTaxRateInput = z.infer<typeof updateTaxRateSchema>;
export type UpdateTaxRateStatusInput = z.infer<
  typeof updateTaxRateStatusSchema
>;