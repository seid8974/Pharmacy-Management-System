import type { Request, Response, NextFunction } from "express";
import { createPaymentSchema } from "../schemas/payment.schema";
import * as paymentService from "../services/payment.service";

export const addPayment = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = createPaymentSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid payment information.",
        errors: parsed.error.flatten(),
      });
    }

    const payment = await paymentService.addPayment(
      req.params.saleId as string,
      req.organizationId!,
      parsed.data,
      req.memberBranchId ?? undefined,
    );

    return res.status(201).json({
      message: "Payment recorded successfully.",
      payment,
    });
  } catch (error) {
    return next(error);
  }
};

export const getSalePayments = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const payments = await paymentService.getSalePayments(
      req.params.saleId as string,
      req.organizationId!,
      req.memberBranchId ?? undefined,
    );

    return res.status(200).json({
      message: "Payments retrieved successfully.",
      payments,
    });
  } catch (error) {
    return next(error);
  }
};