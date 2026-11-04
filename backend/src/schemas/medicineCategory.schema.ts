import { z } from "zod";

export const createMedicineCategorySchema = z.object({
  name: z.string()
    .min(2, "Category name must be at least 2 characters")
    .max(100),

  description: z.string().optional(),

  corporationId: z.uuid("Invalid corporation ID"),
});

export const updateMedicineCategorySchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().optional(),
});

export type CreateMedicineCategoryInput = z.infer<
  typeof createMedicineCategorySchema
>;

export type UpdateMedicineCategoryInput = z.infer<
  typeof updateMedicineCategorySchema
>;