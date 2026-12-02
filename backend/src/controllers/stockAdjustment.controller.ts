import type { Request, Response, NextFunction } from "express";

import {
  createStockAdjustmentSchema,
  stockAdjustmentQuerySchema,
  stockAdjustmentIdSchema,
} from "../schemas/stockAdjustment.schema";

import * as stockAdjustmentService from "../services/stockAdjustment.service";

import { createAuditEvent } from "../lib/audit";

function getUserInfo(req: Request) {
  const user = req.authSession!.user;

  if (!user?.id || !req.organizationId) {
    throw new Error("Authentication or active organization is missing.");
  }

  return {
    userId: user.id,
    corporationId: req.organizationId!,
  };
}

export const createStockAdjustment = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = createStockAdjustmentSchema.parse(req.body);
    const { userId, corporationId } = getUserInfo(req);

   const auditEvent = createAuditEvent(req, {
     action: "CREATE",
     entity: "STOCK_ADJUSTMENT",
     branchId: data.branchId,
     description: "Created a stock adjustment",
   });

   const adjustment = await stockAdjustmentService.createStockAdjustment(
      data,
      corporationId,
      userId,
     auditEvent,
    );

    res.status(201).json({
      message: "Stock adjustment created successfully.",
      data: adjustment,
    });
  } catch (error) {
    next(error);
  }
};

export const getAllStockAdjustments = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = stockAdjustmentQuerySchema.parse(req.query);
    const { userId, corporationId } = getUserInfo(req);

    const result = await stockAdjustmentService.getAllStockAdjustments(
      data,
      corporationId,
      userId,
    );

    res.status(200).json({
      message: "Stock adjustments retrieved successfully.",
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

export const getStockAdjustmentById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = stockAdjustmentIdSchema.parse(req.params);
    const { userId, corporationId } = getUserInfo(req);

    const adjustment = await stockAdjustmentService.getStockAdjustmentById(
      id,
      corporationId,
      userId,
    );

    if (!adjustment) {
      res.status(404).json({
        message: "Stock adjustment not found.",
      });
      return;
    }

    res.status(200).json({
      message: "Stock adjustment retrieved successfully.",
      data: adjustment,
    });
  } catch (error) {
    next(error);
  }
};
