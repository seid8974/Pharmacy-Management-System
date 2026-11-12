import { z } from "zod";

// ==========================================
// SUPPLIER VALIDATION
// ==========================================

export const createSupplierSchema = z.object({
  name: z
    .string()
    .min(3, "Supplier name must be at least 3 characters")
    .max(100),
    contactPerson: z.string().trim().optional().nullable(),
    email: z.email("Invalid email address").optional().nullable(),
    phone: z.string().trim().optional().nullable(),
    address: z.string().trim().optional().nullable(),
    taxNumber: z.string().trim().optional().nullable(),
    licenseNumber: z.string().trim().optional().nullable(),
    paymentTerms: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
    isActive: z.boolean().optional(),
});

export const updateSupplierSchema = z.object({
  name: z.string().min(3).max(100).optional(),
  contactPerson: z.string().trim().optional().nullable(),
    email: z.email("Invalid email address").optional().nullable(),
    phone: z.string().trim().optional().nullable(),
    address: z.string().trim().optional().nullable(),
    taxNumber: z.string().trim().optional().nullable(),
    licenseNumber: z.string().trim().optional().nullable(),
    paymentTerms: z.string().trim().optional().nullable(),
    notes: z.string().trim().optional().nullable(),
    isActive: z.boolean().optional(),
});


export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;

export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;