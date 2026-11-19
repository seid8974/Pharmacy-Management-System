import { z } from "zod";

export const createBranchSchema = z.object({
  name: z.string().min(3).max(100),
  code: z.string().min(3).max(20),
  address: z.string().optional(),
  phone: z.string().optional(),
});

export const updateBranchSchema = z.object({
  name: z.string().min(3).max(100).optional(),
  code: z.string().min(3).max(20).optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
});

export const updateBranchStatusSchema = z.object({
  isActive: z.boolean(),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
