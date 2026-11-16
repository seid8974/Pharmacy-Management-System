import type { Request, Response, NextFunction } from "express";

import {
  inventoryQuerySchema,
  inventoryIdSchema,
  medicineInventoryParamsSchema,
} from "../schemas/inventory.schema";

import * as inventoryService from "../services/inventory.service";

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

export const getAllInventory = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = inventoryQuerySchema.parse(req.query);
    const { userId, corporationId } = getUserInfo(req);

    const inventory = await inventoryService.getAllInventory(
      data,
      corporationId,
      userId,
    );

    res.status(200).json({
      message: "Inventory retrieved successfully.",
      data: inventory,
    });
  } catch (error) {
    next(error);
  }
};

export const getInventoryById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = inventoryIdSchema.parse(req.params);
    const { userId, corporationId } = getUserInfo(req);

    const inventory = await inventoryService.getInventoryById(
      id,
      corporationId,
      userId,
    );

    if (!inventory) {
      res.status(404).json({
        message: "Inventory record not found.",
      });
      return;
    }

    res.status(200).json({
      message: "Inventory retrieved successfully.",
      data: inventory,
    });
  } catch (error) {
    next(error);
  }
};

export const getLowStockInventory = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = inventoryQuerySchema.parse(req.query);
    const { userId, corporationId } = getUserInfo(req);

    const inventory = await inventoryService.getLowStockInventory(
      data,
      corporationId,
      userId,
    );

    res.status(200).json({
      message: "Low-stock inventory retrieved successfully.",
      data: inventory,
      total: inventory.length,
    });
  } catch (error) {
    next(error);
  }
};

export const getInventoryByMedicine = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { medicineId } = medicineInventoryParamsSchema.parse(req.params);

    const { userId, corporationId } = getUserInfo(req);

    const inventory = await inventoryService.getInventoryByMedicine(
      medicineId,
      corporationId,
      userId,
    );

    res.status(200).json({
      message: "Medicine inventory retrieved successfully.",
      data: inventory,
    });
  } catch (error) {
    next(error);
  }
};
