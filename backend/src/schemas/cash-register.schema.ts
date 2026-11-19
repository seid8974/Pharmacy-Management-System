
import { z } from "zod";

export const createCashRegisterSchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(2).max(30),
  branchId: z.string().uuid().optional(),
});

export const updateCashRegisterSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  code: z.string().trim().min(2).max(30).optional(),
  isActive: z.boolean().optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: "Provide at least one field to update.",
});

export const openCashSessionSchema = z.object({
  openingBalance: z.number().min(0),
  notes: z.string().trim().max(500).optional(),
});

export const cashMovementSchema = z.object({
  type: z.enum(["CASH_IN", "CASH_OUT", "ADJUSTMENT"]),
  // CASH_IN/CASH_OUT must be positive.
  // ADJUSTMENT can be positive or negative, but not zero.
  amount: z.number().refine((value) => value !== 0, {
    message: "Amount cannot be zero.",
  }),
  description: z.string().trim().max(500).optional(),
  reference: z.string().trim().max(100).optional(),
});

export const closeCashSessionSchema = z.object({
  actualClosing: z.number().min(0),
  notes: z.string().trim().max(500).optional(),
});

export type CreateCashRegisterInput = z.infer<
  typeof createCashRegisterSchema
>;
export type UpdateCashRegisterInput = z.infer<
  typeof updateCashRegisterSchema
>;
export type OpenCashSessionInput = z.infer<
  typeof openCashSessionSchema
>;
export type CashMovementInput = z.infer<
  typeof cashMovementSchema
>;
export type CloseCashSessionInput = z.infer<
  typeof closeCashSessionSchema
>;
