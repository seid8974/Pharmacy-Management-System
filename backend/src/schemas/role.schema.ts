import { z } from "zod";

const roleName = z
  .string()
  .trim()
  .min(3, "Role name must be at least 3 characters")
  .max(50, "Role name must not exceed 50 characters")
  .transform((value) => value.toUpperCase().replace(/\s+/g, "_"))
  .refine(
    (value) => /^[A-Z][A-Z0-9_]*$/.test(value),
    "Use letters, numbers, and underscores only",
  );

export const createRoleSchema = z.object({
  name: roleName,
  description: z.string().trim().max(255).optional(),
  permissions: z.array(z.string().trim().min(1)).default([]),
});

export const updateRoleSchema = z
  .object({
    name: roleName.optional(),
    description: z.string().trim().max(255).nullable().optional(),
    permissions: z.array(z.string().trim().min(1)).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });