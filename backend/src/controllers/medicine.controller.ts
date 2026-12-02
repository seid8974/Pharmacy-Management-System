import type { Request, Response, NextFunction } from "express";
import * as medicineService from "../services/medicine.service";
import {
  createMedicineSchema,
  updateMedicineSchema,
} from "../schemas/medicine.schema";

import { createAuditEvent } from "../lib/audit";

// CREATE MEDICINE
export const createMedicine = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res
        .status(403)
        .json({ message: "Corporation Information not found" });
    }

    const validatedData = createMedicineSchema.parse(req.body);

    const auditEvent = createAuditEvent(req, {
      action: "CREATE",
      entity: "MEDICINE",
      description: "Created a medicine",
    });

    const medicine = await medicineService.createMedicine(
      validatedData,
      corporationId,
      auditEvent,
    );

    return res.status(201).json({
      message: "Medicine created successfully",
      data: medicine,
    });
  } catch (error) {
    next(error);
  }
};

// GET ALL MEDICINES
export const getAllMedicines = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res
        .status(403)
        .json({ message: "Corporation Information not found" });
    }

    const medicines = await medicineService.getAllMedicines(corporationId);

    return res.status(200).json({
      message: "Medicines retrieved successfully",
      medicines,
    });
  } catch (error) {
    next(error);
  }
};

// GET MEDICINE BY ID
export const getMedicineById = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res
        .status(403)
        .json({ message: "Corporation Information not found" });
    }

    const medicine = await medicineService.getMedicineById(
      req.params.id!,
      corporationId,
    );

    if (!medicine) {
      return res.status(404).json({ message: "Medicine not found" });
    }

    return res.status(200).json({
      message: "Medicine retrieved successfully",
      medicine,
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE MEDICINE
export const updateMedicine = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res
        .status(403)
        .json({ message: "Corporation Information not found" });
    }

    const validatedData = updateMedicineSchema.parse(req.body);

    const auditEvent = createAuditEvent(req, {
      action: "UPDATE",
      entity: "MEDICINE",
      entityId: req.params.id!,
      description: "Updated a medicine",
    });

    const updatedMedicine = await medicineService.updateMedicine(
      req.params.id!,
      validatedData,
      corporationId,
      auditEvent,
    );

    return res.status(200).json({
      message: "Medicine updated successfully",
      updatedMedicine,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteMedicine = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res
        .status(403)
        .json({ message: "Corporation Information not found" });
    }

    const auditEvent = createAuditEvent(req, {
      action: "DELETE",
      entity: "MEDICINE",
      entityId: req.params.id!,
      description: "Deactivated a medicine",
    });

    const deletedMedicine = await medicineService.deleteMedicine(
      req.params.id!,
      corporationId,
      auditEvent,
    );

    return res.status(200).json({
      message: "Medicine deleted successfully",
      deletedMedicine,
    });
  } catch (error) {
    next(error);
  }
};
