import type { Request, Response, NextFunction } from "express";
import * as medicineService from "../services/medicine.service";
import {
  createMedicineSchema,
  updateMedicineSchema,
} from "../schemas/medicine.schema";

import { recordAudit } from "../lib/audit";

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

    const medicine = await medicineService.createMedicine(
      validatedData,
      corporationId,
    );

    await recordAudit(req, {
      action: "CREATE",
      entity: "MEDICINE",
      entityId: medicine.id,
      description: `Created medicine: ${medicine.genericName} ${medicine.strength}`,
    });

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

    const updatedMedicine = await medicineService.updateMedicine(
      req.params.id!,
      validatedData,
      corporationId,
    );

    await recordAudit(req, {
      action: "UPDATE",
      entity: "MEDICINE",
      entityId: updatedMedicine.id,
      description: `Updated medicine: ${updatedMedicine.genericName} ${updatedMedicine.strength}`,
    });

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

    const deletedMedicine = await medicineService.deleteMedicine(
      req.params.id!,
      corporationId,
    );

    await recordAudit(req, {
      action: "DELETE",
      entity: "MEDICINE",
      entityId: deletedMedicine.id,
      description: `Deleted medicine: ${deletedMedicine.genericName} ${deletedMedicine.strength}`,
    });

    return res.status(200).json({
      message: "Medicine deleted successfully",
      deletedMedicine,
    });
  } catch (error) {
    next(error);
  }
};
