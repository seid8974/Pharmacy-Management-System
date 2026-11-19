import type { Request, Response, NextFunction } from "express";
import * as invoiceService from "../services/invoice.service";

export const getInvoices = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(req.query.limit) || 10),
    );

    const result = await invoiceService.getInvoices(
      req.organizationId!,
      req.memberBranchId ?? undefined,
      page,
      limit,
    );

    return res.status(200).json({
      message: "Invoices retrieved successfully.",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
};

export const getInvoiceById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const invoice = await invoiceService.getInvoiceById(
      req.params.id as string,
      req.organizationId!,
      req.memberBranchId ?? undefined,
    );

    return res.status(200).json({
      message: "Invoice retrieved successfully.",
      invoice,
    });
  } catch (error) {
    return next(error);
  }
};