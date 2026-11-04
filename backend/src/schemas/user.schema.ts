import { z } from "zod";

// ==========================================
// CREATE USER VALIDATION
// ==========================================

export const createUserSchema = z.object({
  firstName: z
    .string()
    .min(3, "First name must be at least 3 characters")
    .max(50),

  lastName: z
    .string()
    .min(3, "Last name must be at least 3 characters")
    .max(50),

  email: z.email("Please provide a valid email address"),

  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100),

  phone: z.string().optional(),

  corporationId: z.string().uuid("Invalid corporation ID"),

  branchId: z.uuid("Invalid branch ID").optional(),

  roleId: z.uuid("Invalid role ID"),
});

// ==========================================
// UPDATE USER VALIDATION
// ==========================================

export const updateUserSchema = z.object({
  firstName: z.string().min(2).max(50).optional(),

  lastName: z.string().min(2).max(50).optional(),

  phone: z.string().optional(),

  branchId: z.string().uuid().nullable().optional(),

  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional(),
});

// ==========================================
// ASSIGN ROLE VALIDATION
// ==========================================

export const assignRoleSchema = z.object({
  roleId: z.string().uuid("Invalid role ID"),
});

// ==========================================
// TYPESCRIPT TYPES
// ==========================================

export type CreateUserInput = z.infer<typeof createUserSchema>;

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export type AssignRoleInput = z.infer<typeof assignRoleSchema>;
