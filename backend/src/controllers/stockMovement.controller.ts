import type { Request, Response, NextFunction } from "express";

import {
  stockMovementQuerySchema,
  stockMovementIdSchema,
  medicineMovementParamsSchema,
} from "../schemas/stockMovement.schema";

import * as stockMovementService from "../services/stockMovement.service";

function getUserInfo(req: Request) {
  const user = req.authSession!.user;

  return {
    userId: user.id,
    corporationId: req.organizationId!,
  };
}

export const getAllStockMovements = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = stockMovementQuerySchema.parse(req.query);
    const { userId, corporationId } = getUserInfo(req);

    const result = await stockMovementService.getAllStockMovements(
      data,
      corporationId,
      userId,
    );

    res.status(200).json({
      message: "Stock movements retrieved successfully.",
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

export const getStockMovementById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = stockMovementIdSchema.parse(req.params);
    const { userId, corporationId } = getUserInfo(req);

    const movement = await stockMovementService.getStockMovementById(
      id,
      corporationId,
      userId,
    );

    if (!movement) {
      res.status(404).json({
        message: "Stock movement not found.",
      });
      return;
    }

    res.status(200).json({
      message: "Stock movement retrieved successfully.",
      data: movement,
    });
  } catch (error) {
    next(error);
  }
};

export const getStockMovementsByMedicine = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { medicineId } = medicineMovementParamsSchema.parse(req.params);

    const { userId, corporationId } = getUserInfo(req);

    const result = await stockMovementService.getStockMovementsByMedicine(
      medicineId,
      corporationId,
      userId,
    );

    res.status(200).json({
      message: "Medicine stock history retrieved successfully.",
      ...result,
    });
  } catch (error) {
    next(error);
  }
};
