import type { NextFunction, Request, Response } from "express";
import * as categoryService from "../services/medicineCategory.service";
import {
  createMedicineCategorySchema,
  updateMedicineCategorySchema,
} from "../schemas/medicineCategory.schema";

import { createAuditEvent } from "../lib/audit";

const getCorporationId = (req: Request): string | null => {
  return req.organizationId ?? null;
};

// Create category
export const createCategory = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = getCorporationId(req);

    if (!corporationId) {
      return res.status(403).json({
        message: "Your account is not associated with a corporation.",
      });
    }

    const validatedData = createMedicineCategorySchema.parse(req.body);

    const auditEvent = createAuditEvent(req, {
      action: "CREATE",
      entity: "MEDICINE_CATEGORY",
      description: "Created a medicine category",
    });

    const category = await categoryService.createCategory(
      validatedData,
      corporationId,
      auditEvent,
    );

    return res.status(201).json({
      message: "Medicine category created successfully",
      data: category,
    });
  } catch (error) {
    return next(error);
  }
};

// Get all categories
export const getAllCategories = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = getCorporationId(req);

    if (!corporationId) {
      return res.status(403).json({
        message: "Your account is not associated with a corporation.",
      });
    }

    const categories = await categoryService.getAllCategories(corporationId);

    return res.status(200).json({
      message: "Medicine categories retrieved successfully",
      data: categories,
    });
  } catch (error) {
    return next(error);
  }
};

// Get categories by corporation
export const getCategoriesByCorporation = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = getCorporationId(req);

    if (!corporationId) {
      return res.status(403).json({
        message: "Your account is not associated with a corporation.",
      });
    }

    const categories =
      await categoryService.getCategoriesByCorporation(corporationId);

    return res.status(200).json({
      message: "Corporation categories retrieved successfully",
      data: categories,
    });
  } catch (error) {
    return next(error);
  }
};

// Get one category
export const getCategoryById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = getCorporationId(req);

    if (!corporationId) {
      return res.status(403).json({
        message: "Your account is not associated with a corporation.",
      });
    }

    const category = await categoryService.getCategoryById(
      req.params.id as string,
      corporationId,
    );

    return res.status(200).json({
      message: "Medicine category retrieved successfully",
      data: category,
    });
  } catch (error) {
    return next(error);
  }
};

// Update category
export const updateCategory = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = getCorporationId(req);

    if (!corporationId) {
      return res.status(403).json({
        message: "Your account is not associated with a corporation.",
      });
    }

    const validatedData = updateMedicineCategorySchema.parse(req.body);

    const auditEvent = createAuditEvent(req, {
      action: "UPDATE",
      entity: "MEDICINE_CATEGORY",
      entityId: req.params.id as string,
      description: "Updated a medicine category",
    });

    const category = await categoryService.updateCategory(
      req.params.id as string,
      corporationId,
      validatedData,
      auditEvent,
    );

    return res.status(200).json({
      message: "Medicine category updated successfully",
      data: category,
    });
  } catch (error) {
    return next(error);
  }
};

// Delete category
export const deleteCategory = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = getCorporationId(req);

    if (!corporationId) {
      return res.status(403).json({
        message: "Your account is not associated with a corporation.",
      });
    }

    const auditEvent = createAuditEvent(req, {
      action: "DELETE",
      entity: "MEDICINE_CATEGORY",
      entityId: req.params.id as string,
      description: "Deleted a medicine category",
    });

    await categoryService.deleteCategory(
      req.params.id as string,
      corporationId,
      auditEvent,
    );

    return res.status(200).json({
      message: "Medicine category deleted successfully",
    });
  } catch (error) {
    return next(error);
  }
};
