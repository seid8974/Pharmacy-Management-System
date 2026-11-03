
import { z } from "zod";

// ==========================================
// CORPORATION VALIDATION
// ==========================================

export const createCorporationSchema = z.object({
  name: z
    .string()
    .min(2, "Corporation name must be at least 2 characters")
    .max(100),

  email: z
    .string()
    .email("Please provide a valid email address")
    .optional(),

  phone: z.string().optional(),

  address: z.string().optional(),
});

export const updateCorporationSchema =
  createCorporationSchema.partial();

// ==========================================
// BRANCH VALIDATION
// ==========================================

export const createBranchSchema = z.object({
  name: z
    .string()
    .min(2, "Branch name must be at least 2 characters")
    .max(100),

  code: z
    .string()
    .min(2, "Branch code must be at least 2 characters")
    .max(20),

  address: z.string().optional(),

  phone: z.string().optional(),

  corporationId: z.string().uuid(
    "Invalid corporation ID"
  ),
});

export const updateBranchSchema = z.object({
  name: z.string().min(2).max(100).optional(),

  code: z.string().min(2).max(20).optional(),

  address: z.string().optional(),

  phone: z.string().optional(),

  isActive: z.boolean().optional(),
});

// ==========================================
// TYPESCRIPT TYPES
// ==========================================

export type CreateCorporationInput =
  z.infer<typeof createCorporationSchema>;

export type UpdateCorporationInput =
  z.infer<typeof updateCorporationSchema>;

export type CreateBranchInput =
  z.infer<typeof createBranchSchema>;

export type UpdateBranchInput =
  z.infer<typeof updateBranchSchema>;
