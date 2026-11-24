import type { Request, Response, NextFunction } from "express";
import {
  createBranchSchema,
  updateBranchSchema,
  updateBranchStatusSchema,
} from "../schemas/branch.schema";
import * as branchService from "../services/branch.service";

import { recordAudit } from "../lib/audit";

export const createBranch = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = createBranchSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Validation failed",
        errors: parsed.error.flatten(),
      });
    }

    const branch = await branchService.createBranch(
      req.organizationId!,
      parsed.data,
    );

    await recordAudit(req, {
      action: "CREATE",
      entity: "BRANCH",
      entityId: branch.id,
      description: `Created branch: ${branch.id}`,
    });

    return res.status(201).json({
      message: "Branch created successfully",
      branch,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes("already exists")) {
        return res.status(409).json({ message: error.message });
      }

      if (error.message === "Corporation not found") {
        return res.status(404).json({ message: error.message });
      }
    }

    return next(error);
  }
};

export const getBranches = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const branchId = req.memberBranchId || undefined;

    const branches = await branchService.getBranches(
      req.organizationId!,
      branchId,
    );

    return res.status(200).json({
      branches,
    });
  } catch (error) {
    return next(error);
  }
};

export const getBranchById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const branch = await branchService.getBranchById(
      req.organizationId!,
      req.params.id as string,
    );

    // Branch managers cannot view another branch.
    if (!branch || (req.memberBranchId && req.memberBranchId !== branch.id)) {
      return res.status(404).json({
        message: "Branch not found",
      });
    }

    return res.status(200).json({ branch });
  } catch (error) {
    return next(error);
  }
};

export const updateBranch = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = updateBranchSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Validation failed",
        errors: parsed.error.flatten(),
      });
    }

    const branch = await branchService.updateBranch(
      req.organizationId!,
      req.params.id as string,
      parsed.data,
    );

    await recordAudit(req, {
      action: "UPDATE",
      entity: "BRANCH",
      entityId: branch.id,
      description: `Updated branch: ${branch.id}`,
    });

    return res.status(200).json({
      message: "Branch updated successfully",
      branch,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "Branch not found") {
        return res.status(404).json({ message: error.message });
      }

      if (error.message.includes("already exists")) {
        return res.status(409).json({ message: error.message });
      }
    }

    return next(error);
  }
};

export const updateBranchStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = updateBranchStatusSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Validation failed",
        errors: parsed.error.flatten(),
      });
    }

    const branch = await branchService.updateBranchStatus(
      req.organizationId!,
      req.params.id as string,
      parsed.data.isActive,
    );

    await recordAudit(req, {
      action: parsed.data.isActive ? "ACTIVATE" : "DEACTIVATE",
      entity: "BRANCH",
      entityId: branch.id,
      description: `Branch ${branch.id} status changed to ${
        parsed.data.isActive ? "active" : "inactive"
      }`,
    });

    return res.status(200).json({
      message: "Branch status updated successfully",
      branch,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Branch not found") {
      return res.status(404).json({ message: error.message });
    }

    return next(error);
  }
};
