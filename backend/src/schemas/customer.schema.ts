
import { z } from "zod";

export const createCustomerSchema = z.object({
  firstName: z.string().trim().min(2).max(100),
  lastName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().optional().nullable(),
  phone: z.string().trim().min(7).max(20),
  address: z.string().trim().max(500).optional().nullable(),
  dateOfBirth: z.coerce.date().optional().nullable(),
  gender: z.string().trim().max(30).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const updateCustomerSchema = createCustomerSchema
  .partial()
  .extend({
    isActive: z.boolean().optional(),
  });

export type CreateCustomerInput = z.infer<
  typeof createCustomerSchema
>;

export type UpdateCustomerInput = z.infer<
  typeof updateCustomerSchema
>;
