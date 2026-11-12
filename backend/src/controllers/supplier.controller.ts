import type { Request, Response, NextFunction } from "express";
import * as supplierService from "../services/supplier.service";
import {
  createSupplierSchema,
  updateSupplierSchema,
} from "../schemas/supplier.schema";

// CREATE SUPPLIER
export const createSupplier = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.authSession?.user.corporationId;

    if (!corporationId) {
      return res.status(403).json({ message: "Corporation access denied!" });
    }

    const validatedData = createSupplierSchema.parse(req.body);

    const supplier = await supplierService.createSupplier(
      validatedData,
      corporationId,
    );

    return res.status(201).json({
      message: "Supplier created successfully",
      supplier,
    });
  } catch (error) {
    next(error);
  }
};

// GET ALL SUPPLIERS
export const getAllSuppliers = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.authSession?.user.corporationId;

    if (!corporationId) {
      return res
        .status(403)
        .json({ message: "Corporation Information not found" });
    }

    const suppliers = await supplierService.getAllSuppliers(corporationId);

    return res.status(200).json({
      message: "Suppliers retrieved successfully",
      suppliers,
    });
  } catch (error) {
    next(error);
  }
};

// GET SUPPLIER BY ID
export const getSupplierById = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.authSession?.user.corporationId;

    if (!corporationId) {
      return res
        .status(403)
        .json({ message: "Corporation Information not found" });
    }

    const supplier = await supplierService.getSupplierById(
      req.params.id,
      corporationId,
    );

    if (!supplier) {
      return res.status(404).json({ message: "Supplier not found" });
    }

    return res.status(200).json({
      message: "Supplier retrieved successfully",
      supplier,
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE SUPPLIER
export const updateSupplier = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.authSession?.user.corporationId;

    if (!corporationId) {
      return res
        .status(403)
        .json({ message: "Corporation Information not found" });
    }

    const validatedData = updateSupplierSchema.parse(req.body);

    const updatedSupplier = await supplierService.updateSupplier(
      req.params.id,
      validatedData,
      corporationId,
    );

    return res.status(200).json({
      message: "Supplier updated successfully",
      updatedSupplier,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE SUPPLIER (SOFT DELETE)
export const deleteSupplier = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.authSession?.user.corporationId;

    if (!corporationId) {
      return res.status(403).json({ message: "Corporation access denied." });
    }

    const supplier = await supplierService.deleteSupplier(
      req.params.id!,
      corporationId,
    );

    if (!supplier) {
      return res.status(404).json({ message: "Supplier not found." });
    }

    return res.status(200).json({
      message: "Supplier deactivated successfully.",
      supplier,
    });
  } catch (error) {
    next(error);
  }
};
