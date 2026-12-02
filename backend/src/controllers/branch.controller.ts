import type { Request, Response, NextFunction } from "express";
import {
  createBranchSchema,
  updateBranchSchema,
  updateBranchStatusSchema,
} from "../schemas/branch.schema";
import * as branchService from "../services/branch.service";

import { createAuditEvent } from "../lib/audit";
import prisma from "../config/prisma";

const isHQAdmin = async (req: Request): Promise<boolean> => {
  const userId = req.authSession?.user.id;
  const organizationId = req.organizationId;

  if (!userId || !organizationId) {
    return false;
  }

  const membership = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId,
        userId,
      },
    },
    select: {
      role: true,
      memberRoles: {
        where: {
          roleDefinition: {
            organizationId,
          },
        },
        select: {
          roleDefinition: {
            select: {
              name: true,
            },
          },
        },
      },
    },
  });

  if (!membership) {
    return false;
  }

  return (
    membership.role === "HQ_ADMIN" ||
    membership.memberRoles.some(
      (item) => item.roleDefinition.name === "HQ_ADMIN",
    )
  );
};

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

    const auditEvent = createAuditEvent(req, {
      action: "CREATE",
      entity: "BRANCH",
      description: "Created a branch",
    });

    const branch = await branchService.createBranch(
      req.organizationId!,
      parsed.data,
      auditEvent,
    );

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
    const hqAdmin = await isHQAdmin(req);

    // HQ_ADMIN can see every branch in the organization.
    if (hqAdmin) {
      const branches = await branchService.getBranches(
        req.organizationId!,
      );

      return res.status(200).json({ branches });
    }

    // Other authorized users must have an assigned branch.
    if (!req.memberBranchId) {
      return res.status(403).json({
        message: "You do not have an assigned branch.",
      });
    }

    const branches = await branchService.getBranches(
      req.organizationId!,
      req.memberBranchId,
    );

    return res.status(200).json({ branches });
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

    if (!branch) {
      return res.status(404).json({
        message: "Branch not found",
      });
    }

    const hqAdmin = await isHQAdmin(req);

    // HQ_ADMIN can view every branch in the organization.
    if (hqAdmin) {
      return res.status(200).json({ branch });
    }

    // Other users can only view their assigned branch.
    if (!req.memberBranchId || req.memberBranchId !== branch.id) {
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

    const auditEvent = createAuditEvent(req, {
      action: "UPDATE",
      entity: "BRANCH",
      entityId: req.params.id as string,
      description: "Updated a branch",
    });

    const branch = await branchService.updateBranch(
      req.organizationId!,
      req.params.id as string,
      parsed.data,
      auditEvent,
    );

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

    const auditEvent = createAuditEvent(req, {
      action: parsed.data.isActive ? "ACTIVATE" : "DEACTIVATE",
      entity: "BRANCH",
      entityId: req.params.id as string,
      description: "Changed branch status",
    });

    const branch = await branchService.updateBranchStatus(
      req.organizationId!,
      req.params.id as string,
      parsed.data.isActive,
      auditEvent,
    );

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
