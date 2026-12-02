import type { Request, Response, NextFunction } from "express";
import prisma from "../config/prisma";

import {
  createCashRegisterSchema,
  updateCashRegisterSchema,
  openCashSessionSchema,
  cashMovementSchema,
  closeCashSessionSchema,
} from "../schemas/cash-register.schema";

import * as cashService from "../services/cash-register.service";

import { createAuditEvent } from "../lib/audit";

// Check all organization roles, including additional assigned roles.
const isHQAdmin = async (req: Request): Promise<boolean> => {
  const userId = req.authSession?.user.id;
  const organizationId = req.organizationId;

  if (!userId || !organizationId) return false;

  const membership = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId,
        userId,
      },
    },
    include: {
      memberRoles: {
        where: {
          roleDefinition: { organizationId },
        },
        select: {
          role: true,
          roleDefinition: {
            select: { name: true },
          },
        },
      },
    },
  });

  if (!membership) return false;

  const roles = new Set([
    membership.role,
    ...membership.memberRoles.flatMap((item) => [
      item.role,
      item.roleDefinition.name,
    ]),
  ]);

  return roles.has("HQ_ADMIN");
};

// HQ_ADMIN can access all branches.
// Other staff are restricted to their assigned branch.
const getBranchScope = async (
  req: Request,
): Promise<string | undefined | null> => {
  if (await isHQAdmin(req)) return undefined;
  return req.memberBranchId ?? null;
};

export const createCashRegister = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = createCashRegisterSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid cash register information.",
        errors: parsed.error.flatten(),
      });
    }

    const hqAdmin = await isHQAdmin(req);
    let branchId: string;

    if (hqAdmin) {
      if (!parsed.data.branchId) {
        return res.status(400).json({
          message: "HQ_ADMIN must select a branch.",
        });
      }
      branchId = parsed.data.branchId;
    } else {
      if (!req.memberBranchId) {
        return res.status(403).json({
          message: "You must be assigned to a branch.",
        });
      }
      if (parsed.data.branchId && parsed.data.branchId !== req.memberBranchId) {
        return res.status(403).json({
          message: "You cannot create a register for another branch.",
        });
      }
      branchId = req.memberBranchId;
    }

    const auditEvent = createAuditEvent(req, {
      action: "CREATE",
      entity: "CASH_REGISTER",
      branchId,
      description: "Created a cash register",
    });

    const register = await cashService.createCashRegister(
      parsed.data,
      req.organizationId!,
      branchId,
      auditEvent,
    );

    return res.status(201).json({
      message: "Cash register created successfully.",
      register,
    });
  } catch (error) {
    return next(error);
  }
};

export const getCashRegisters = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const branchScope = await getBranchScope(req);

    if (branchScope === null) {
      return res.status(403).json({
        message: "You must be assigned to a branch.",
      });
    }

    const registers = await cashService.getCashRegisters(
      req.organizationId!,
      branchScope,
    );

    return res.status(200).json({
      message: "Cash registers retrieved successfully.",
      registers,
    });
  } catch (error) {
    return next(error);
  }
};

export const getCashRegisterById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const branchScope = await getBranchScope(req);

    if (branchScope === null) {
      return res.status(403).json({
        message: "You must be assigned to a branch.",
      });
    }

    const register = await cashService.getCashRegisterById(
      req.params.id as string,
      req.organizationId!,
      branchScope,
    );

    return res.status(200).json({
      message: "Cash register retrieved successfully.",
      register,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateCashRegister = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = updateCashRegisterSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid cash register information.",
        errors: parsed.error.flatten(),
      });
    }

    const branchScope = await getBranchScope(req);

    if (branchScope === null) {
      return res.status(403).json({
        message: "You must be assigned to a branch.",
      });
    }

    const auditEvent = createAuditEvent(req, {
      action: "UPDATE",
      entity: "CASH_REGISTER",
      entityId: req.params.id as string,
      description: "Updated a cash register",
    });

    const register = await cashService.updateCashRegister(
      req.params.id as string,
      parsed.data,
      req.organizationId!,
      branchScope,
      auditEvent,
    );

    return res.status(200).json({
      message: "Cash register updated successfully.",
      register,
    });
  } catch (error) {
    return next(error);
  }
};

// ---------------------------------------------------------------------
// SESSIONS
// ---------------------------------------------------------------------

export const openCashSession = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = openCashSessionSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid cash session information.",
        errors: parsed.error.flatten(),
      });
    }

    const branchScope = await getBranchScope(req);

    if (branchScope === null) {
      return res.status(403).json({
        message: "You must be assigned to a branch.",
      });
    }

    const auditEvent = createAuditEvent(req, {
      action: "OPEN",
      entity: "CASH_SESSION",
      description: "Opened a cash session",
    });

    const session = await cashService.openCashSession(
      req.params.registerId as string,
      parsed.data,
      req.organizationId!,
      req.authSession!.user.id,
      branchScope,
      auditEvent,
    );

    return res.status(201).json({
      message: "Cash session opened successfully.",
      session,
    });
  } catch (error) {
    return next(error);
  }
};

export const getCashSessions = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const branchScope = await getBranchScope(req);

    if (branchScope === null) {
      return res.status(403).json({
        message: "You must be assigned to a branch.",
      });
    }

    const registerId =
      typeof req.query.registerId === "string"
        ? req.query.registerId
        : undefined;

    const sessions = await cashService.getCashSessions(
      req.organizationId!,
      branchScope,
      registerId,
    );

    return res.status(200).json({
      message: "Cash sessions retrieved successfully.",
      sessions,
    });
  } catch (error) {
    return next(error);
  }
};

export const getCashSessionById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const branchScope = await getBranchScope(req);

    if (branchScope === null) {
      return res.status(403).json({
        message: "You must be assigned to a branch.",
      });
    }

    const session = await cashService.getCashSessionById(
      req.params.sessionId as string,
      req.organizationId!,
      branchScope,
    );

    return res.status(200).json({
      message: "Cash session retrieved successfully.",
      session,
    });
  } catch (error) {
    return next(error);
  }
};

export const createCashMovement = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = cashMovementSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid cash movement information.",
        errors: parsed.error.flatten(),
      });
    }

    const branchScope = await getBranchScope(req);

    if (branchScope === null) {
      return res.status(403).json({
        message: "You must be assigned to a branch.",
      });
    }

    const auditEvent = createAuditEvent(req, {
      action: "CREATE",
      entity: "CASH_MOVEMENT",
      description: "Recorded a cash movement",
      metadata: {
        movementType: parsed.data.type,
      },
    });

    const movement = await cashService.createCashMovement(
      req.params.sessionId as string,
      parsed.data,
      req.organizationId!,
      branchScope,
      auditEvent,
    );

    return res.status(201).json({
      message: "Cash movement recorded successfully.",
      movement,
    });
  } catch (error) {
    return next(error);
  }
};

export const closeCashSession = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = closeCashSessionSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid cash closing information.",
        errors: parsed.error.flatten(),
      });
    }

    const branchScope = await getBranchScope(req);

    if (branchScope === null) {
      return res.status(403).json({
        message: "You must be assigned to a branch.",
      });
    }

    const auditEvent = createAuditEvent(req, {
      action: "CLOSE",
      entity: "CASH_SESSION",
      entityId: req.params.sessionId as string,
      description: "Closed a cash session",
    });

    const session = await cashService.closeCashSession(
      req.params.sessionId as string,
      parsed.data,
      req.organizationId!,
      req.authSession!.user.id,
      branchScope,
      auditEvent,
    );

    return res.status(200).json({
      message: "Cash session closed successfully.",
      session,
    });
  } catch (error) {
    return next(error);
  }
};
