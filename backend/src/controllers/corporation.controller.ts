import type { NextFunction, Request, Response } from "express";

import * as corporationService from "../services/corporation.service";

import {
  createCorporationSchema,
  updateCorporationSchema,
  createBranchSchema,
  updateBranchSchema,
} from "../schemas/corporation.schema";
import {
  createAuditEvent,
  createCorporationCreationAuditEvent,
} from "../lib/audit";

// ==========================================
// CORPORATION CONTROLLERS
// ==========================================

// Create corporation
export const createCorporation = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const validatedData = createCorporationSchema.parse(req.body);

    const corporation = await corporationService.createCorporation(
      validatedData,
      (corporationId) =>
        createCorporationCreationAuditEvent(req, corporationId, {
          action: "CREATE",
          entity: "CORPORATION",
          description: "Created an organization",
        }),
    );

    return res.status(201).json({
      success: true,
      message: "Corporation created successfully",
      data: corporation,
    });
  } catch (error) {
    return next(error);
  }
};

// Get all corporations
export const getAllCorporations = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not associated with a corporation.",
      });
    }

    const corporations =
      await corporationService.getAllCorporations(corporationId);

    return res.status(200).json({
      success: true,
      data: corporations,
    });
  } catch (error) {
    return next(error);
  }
};

// Get corporation by ID
export const getCorporationById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not associated with a corporation.",
      });
    }

    const corporation = await corporationService.getCorporationById(
      req.params.id as string,
      corporationId,
    );

    if (!corporation) {
      return res.status(404).json({
        success: false,
        message: "Corporation not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: corporation,
    });
  } catch (error) {
    return next(error);
  }
};

// Update corporation
export const updateCorporation = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not associated with a corporation.",
      });
    }

    const validatedData = updateCorporationSchema.parse(req.body);

    const auditEvent = createAuditEvent(req, {
      action: "UPDATE",
      entity: "CORPORATION",
      entityId: corporationId,
      description: "Updated organization settings",
    });

    const corporation = await corporationService.updateCorporation(
      req.params.id as string,
      validatedData,
      corporationId,
      auditEvent,
    );

    return res.status(200).json({
      success: true,
      message: "Corporation updated successfully",
      data: corporation,
    });
  } catch (error) {
    return next(error);
  }
};

// Deactivate corporation without deleting tenant data or audit history.
export const deactivateCorporation = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not associated with a corporation.",
      });
    }

    const auditEvent = createAuditEvent(req, {
      action: "DEACTIVATE",
      entity: "CORPORATION",
      entityId: req.params.id as string,
      description: "Deactivated an organization",
    });

    await corporationService.deactivateCorporation(
      req.params.id as string,
      corporationId,
      auditEvent,
    );

    return res.status(200).json({
      success: true,
      message: "Corporation deactivated successfully",
    });
  } catch (error) {
    return next(error);
  }
};

// ==========================================
// BRANCH CONTROLLERS
// ==========================================

// Create branch
export const createBranch = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not associated with a corporation.",
      });
    }

    const validatedData = createBranchSchema.parse(req.body);

    const auditEvent = createAuditEvent(req, {
      action: "CREATE",
      entity: "BRANCH",
      description: "Created a branch",
    });

    const branch = await corporationService.createBranch(
      validatedData,
      corporationId,
      auditEvent,
    );

    return res.status(201).json({
      success: true,
      message: "Branch created successfully",
      data: branch,
    });
  } catch (error) {
    return next(error);
  }
};

// Get branches by corporation
export const getBranchesByCorporation = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not associated with a corporation.",
      });
    }

    const branches =
      await corporationService.getBranchesByCorporation(corporationId);

    return res.status(200).json({
      success: true,
      data: branches,
    });
  } catch (error) {
    return next(error);
  }
};

// Get branch by ID
export const getBranchById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not associated with a corporation.",
      });
    }

    const branch = await corporationService.getBranchById(
      req.params.id as string,
      corporationId,
    );

    if (!branch) {
      return res.status(404).json({
        success: false,
        message: "Branch not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: branch,
    });
  } catch (error) {
    return next(error);
  }
};

// Update branch
export const updateBranch = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not associated with a corporation.",
      });
    }

    const validatedData = updateBranchSchema.parse(req.body);

    const auditEvent = createAuditEvent(req, {
      action: "UPDATE",
      entity: "BRANCH",
      entityId: req.params.id as string,
      description: "Updated a branch",
    });

    const branch = await corporationService.updateBranch(
      req.params.id as string,
      validatedData,
      corporationId,
      auditEvent,
    );

    return res.status(200).json({
      success: true,
      message: "Branch updated successfully",
      data: branch,
    });
  } catch (error) {
    return next(error);
  }
};

// Activate/deactivate branch
export const updateBranchStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not associated with a corporation.",
      });
    }

    const auditEvent = createAuditEvent(req, {
      action: req.body.isActive ? "ACTIVATE" : "DEACTIVATE",
      entity: "BRANCH",
      entityId: req.params.id as string,
      description: "Changed branch status",
    });

    const branch = await corporationService.updateBranchStatus(
      req.params.id as string,
      req.body.isActive,
      corporationId,
      auditEvent,
    );

    return res.status(200).json({
      success: true,
      message: `Branch ${
        req.body.isActive ? "activated" : "deactivated"
      } successfully`,
      data: branch,
    });
  } catch (error) {
    return next(error);
  }
};
