import { Request, Response } from "express";

import * as corporationService from "../services/corporation.service";

import {
  createCorporationSchema,
  updateCorporationSchema,
  createBranchSchema,
  updateBranchSchema,
} from "../schemas/corporation.schema";
import { recordAudit } from "../lib/audit";

// ==========================================
// CORPORATION CONTROLLERS
// ==========================================

// Create corporation
export const createCorporation = async (req: Request, res: Response) => {
  try {
    const validatedData = createCorporationSchema.parse(req.body);

    const corporation =
      await corporationService.createCorporation(validatedData);

    return res.status(201).json({
      success: true,
      message: "Corporation created successfully",
      data: corporation,
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Get all corporations
export const getAllCorporations = async (req: Request, res: Response) => {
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
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get corporation by ID
export const getCorporationById = async (req: Request, res: Response) => {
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
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Update corporation
export const updateCorporation = async (req: Request, res: Response) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not associated with a corporation.",
      });
    }

    const validatedData = updateCorporationSchema.parse(req.body);

    const corporation = await corporationService.updateCorporation(
      req.params.id as string,
      validatedData,
      corporationId,
    );

    await recordAudit(req, {
      action: "UPDATE",
      entity: "CORPORATION",
      entityId: corporation.id,
      description: "Updated corporation information",
    });

    return res.status(200).json({
      success: true,
      message: "Corporation updated successfully",
      data: corporation,
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Delete corporation
export const deleteCorporation = async (req: Request, res: Response) => {
  try {
    await corporationService.deleteCorporation(req.params.id as string);

    return res.status(200).json({
      success: true,
      message: "Corporation deleted successfully",
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// ==========================================
// BRANCH CONTROLLERS
// ==========================================

// Create branch
export const createBranch = async (req: Request, res: Response) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not associated with a corporation.",
      });
    }

    const validatedData = createBranchSchema.parse(req.body);

    const branch = await corporationService.createBranch(
      validatedData,
      corporationId,
    );

    await recordAudit(req, {
      action: "CREATE",
      entity: "BRANCH",
      entityId: branch.id,
      description: `Created branch: ${branch.name}`,
    });

    return res.status(201).json({
      success: true,
      message: "Branch created successfully",
      data: branch,
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Get branches by corporation
export const getBranchesByCorporation = async (req: Request, res: Response) => {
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
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get branch by ID
export const getBranchById = async (req: Request, res: Response) => {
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
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Update branch
export const updateBranch = async (req: Request, res: Response) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not associated with a corporation.",
      });
    }

    const validatedData = updateBranchSchema.parse(req.body);

    const branch = await corporationService.updateBranch(
      req.params.id as string,
      validatedData,
      corporationId,
    );

    await recordAudit(req, {
      action: "UPDATE",
      entity: "BRANCH",
      entityId: branch.id,
      description: `Updated branch: ${branch.name}`,
    });

    return res.status(200).json({
      success: true,
      message: "Branch updated successfully",
      data: branch,
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Activate/deactivate branch
export const updateBranchStatus = async (req: Request, res: Response) => {
  try {
    const corporationId = req.organizationId;

    if (!corporationId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not associated with a corporation.",
      });
    }

    const branch = await corporationService.updateBranchStatus(
      req.params.id as string,
      req.body.isActive,
      corporationId,
    );

    await recordAudit(req, {
      action: req.body.isActive ? "ACTIVATE" : "DEACTIVATE",
      entity: "BRANCH",
      entityId: branch.id,
      description: `Branch ${branch.name} ${
        req.body.isActive ? "activated" : "deactivated"
      }`,
    });

    return res.status(200).json({
      success: true,
      message: `Branch ${
        req.body.isActive ? "activated" : "deactivated"
      } successfully`,
      data: branch,
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};
