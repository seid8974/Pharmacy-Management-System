import { Request, Response } from "express";
import * as categoryService from "../services/medicineCategory.service";
import {
  createMedicineCategorySchema,
  updateMedicineCategorySchema,
} from "../schemas/medicineCategory.schema";

const getCorporationId = (req: Request): string | null => {
  return req.authSession?.user.corporationId ?? null;
};

// Create category
export const createCategory = async (req: Request, res: Response) => {
  try {
    const corporationId = getCorporationId(req);

    if (!corporationId) {
      return res.status(403).json({
        message: "Your account is not associated with a corporation.",
      });
    }

    const validatedData = createMedicineCategorySchema.parse(req.body);

    const category = await categoryService.createCategory(
      validatedData,
      corporationId,
    );

    return res.status(201).json({
      message: "Medicine category created successfully",
      data: category,
    });
  } catch (error: any) {
    return res.status(400).json({
      message: error.message || "Failed to create category",
    });
  }
};

// Get all categories
export const getAllCategories = async (req: Request, res: Response) => {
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
  } catch (error: any) {
    return res.status(500).json({
      message: error.message || "Failed to retrieve categories",
    });
  }
};

// Get categories by corporation
export const getCategoriesByCorporation = async (
  req: Request,
  res: Response,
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
  } catch (error: any) {
    return res.status(500).json({
      message: error.message || "Failed to retrieve categories",
    });
  }
};

// Get one category
export const getCategoryById = async (req: Request, res: Response) => {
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
  } catch (error: any) {
    const status = error.message === "Medicine category not found" ? 404 : 500;

    return res.status(status).json({
      message: error.message || "Failed to retrieve category",
    });
  }
};

// Update category
export const updateCategory = async (req: Request, res: Response) => {
  try {
    const corporationId = getCorporationId(req);

    if (!corporationId) {
      return res.status(403).json({
        message: "Your account is not associated with a corporation.",
      });
    }

    const validatedData = updateMedicineCategorySchema.parse(req.body);

    const category = await categoryService.updateCategory(
      req.params.id as string,
      corporationId,
      validatedData,
    );

    return res.status(200).json({
      message: "Medicine category updated successfully",
      data: category,
    });
  } catch (error: any) {
    const status = error.message === "Medicine category not found" ? 404 : 400;

    return res.status(status).json({
      message: error.message || "Failed to update category",
    });
  }
};

// Delete category
export const deleteCategory = async (req: Request, res: Response) => {
  try {
    const corporationId = getCorporationId(req);

    if (!corporationId) {
      return res.status(403).json({
        message: "Your account is not associated with a corporation.",
      });
    }

    await categoryService.deleteCategory(
      req.params.id as string,
      corporationId,
    );

    return res.status(200).json({
      message: "Medicine category deleted successfully",
    });
  } catch (error: any) {
    const status = error.message === "Medicine category not found" ? 404 : 400;

    return res.status(status).json({
      message: error.message || "Failed to delete category",
    });
  }
};
