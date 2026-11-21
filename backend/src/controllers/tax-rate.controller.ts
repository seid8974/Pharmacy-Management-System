import { Request, Response, NextFunction } from "express";
import {
  createTaxRateSchema,
  updateTaxRateSchema,
  updateTaxRateStatusSchema,
} from "../schemas/tax-rate.schema";
import * as taxRateService from "../services/tax-rate.service";

import { recordAudit } from "../lib/audit";

export const createTaxRate = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = createTaxRateSchema.parse(req.body);

    const taxRate = await taxRateService.createTaxRate(
      req.organizationId!,
      data,
    );

    await recordAudit(req, {
  action: "CREATE",
  entity: "TAX_RATE",
  entityId: taxRate.id,
  description: `Created tax rate: ${taxRate.name}`,
});

    return res.status(201).json({
      message: "Tax rate created successfully.",
      taxRate,
    });
  } catch (error) {
    next(error);
  }
};

export const getTaxRates = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const taxRates = await taxRateService.getTaxRates(req.organizationId!);

    return res.status(200).json({
      message: "Tax rates retrieved successfully.",
      taxRates,
    });
  } catch (error) {
    next(error);
  }
};

export const getTaxRateById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const taxRate = await taxRateService.getTaxRateById(
      req.params.id as string,
      req.organizationId!,
    );

    return res.status(200).json({
      message: "Tax rate retrieved successfully.",
      taxRate,
    });
  } catch (error) {
    next(error);
  }
};

export const updateTaxRate = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = updateTaxRateSchema.parse(req.body);

    const taxRate = await taxRateService.updateTaxRate(
      req.params.id as string,
      req.organizationId!,
      data,
    );

    await recordAudit(req, {
  action: "UPDATE",
  entity: "TAX_RATE",
  entityId: taxRate.id,
  description: `Updated tax rate: ${taxRate.name}`,
});

    return res.status(200).json({
      message: "Tax rate updated successfully.",
      taxRate,
    });
  } catch (error) {
    next(error);
  }
};

export const setDefaultTaxRate = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const taxRate = await taxRateService.setDefaultTaxRate(
      req.params.id as string,
      req.organizationId!,
    );

    await recordAudit(req, {
  action: "SET_DEFAULT",
  entity: "TAX_RATE",
  entityId: taxRate.id,
  description: `Set default tax rate: ${taxRate.name}`,
});

    return res.status(200).json({
      message: "Default tax rate updated successfully.",
      taxRate,
    });
  } catch (error) {
    next(error);
  }
};

export const updateTaxRateStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = updateTaxRateStatusSchema.parse(req.body);

    const taxRate = await taxRateService.updateTaxRateStatus(
      req.params.id as string,
      req.organizationId!,
      data.isActive,
    );

    await recordAudit(req, {
  action: data.isActive ? "ACTIVATE" : "DEACTIVATE",
  entity: "TAX_RATE",
  entityId: taxRate.id,
  description: `Tax rate ${taxRate.id} status changed`,
});

    return res.status(200).json({
      message: "Tax rate status updated successfully.",
      taxRate,
    });
  } catch (error) {
    next(error);
  }
};
