import type { Request, Response, NextFunction } from "express";
import { createSaleSchema } from "../schemas/sale.schema";
import * as saleService from "../services/sale.service";

export const createSale = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = createSaleSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid sale information.",
        errors: parsed.error.flatten(),
      });
    }

    const branchId = req.memberBranchId ?? parsed.data.branchId;

    if (!branchId) {
      return res.status(400).json({
        message: "A branch must be selected for this sale.",
      });
    }

    const sale = await saleService.createSale(
      parsed.data,
      req.organizationId!,
      branchId,
      req.authSession!.user.id,
    );

    return res.status(201).json({
      message: "Sale completed successfully.",
      sale,
    });
  } catch (error) {
    return next(error);
  }
};

export const getSales = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));

    const result = await saleService.getSales(
      req.organizationId!,
      req.memberBranchId ?? undefined,
      page,
      limit,
    );

    return res.status(200).json({
      message: "Sales retrieved successfully.",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
};

export const getSaleById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const sale = await saleService.getSaleById(
      req.params.id as string,
      req.organizationId!,
      req.memberBranchId ?? undefined,
    );

    return res.status(200).json({
      message: "Sale retrieved successfully.",
      sale,
    });
  } catch (error) {
    return next(error);
  }
};
