import { Request, Response } from "express";
import prisma from "../config/prisma";
import * as auditLogService from "../services/audit-log.service";

const getUserId = (req: Request): string => {
  const userId = req.authSession?.user.id;

  if (!userId) {
    throw new Error("Authenticated user not found.");
  }

  return userId;
};

const getParam = (value: string | string[] | undefined): string => {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("Invalid route parameter.");
  }

  return value;
};

const getPositiveNumber = (
  value: unknown,
  defaultValue: number,
  maximum: number,
): number => {
  const parsed = Number(value ?? defaultValue);

  if (!Number.isInteger(parsed) || parsed < 1) {
    return defaultValue;
  }

  return Math.min(parsed, maximum);
};

/**
 * HQ admins can view all organization logs.
 * Branch staff can view logs created by members assigned
 * to their own branch.
 */
const getAuditAccess = async (req: Request) => {
  const member = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId: req.organizationId!,
        userId: getUserId(req),
      },
    },
    include: {
      memberRoles: {
        include: {
          roleDefinition: true,
        },
      },
    },
  });

  if (!member) {
    throw new Error("Organization membership not found.");
  }

  const roles = [
    member.role,
    ...member.memberRoles.map((item) => item.roleDefinition.name),
  ];

  if (roles.includes("HQ_ADMIN")) {
    return { isHQAdmin: true, userIds: undefined };
  }

  if (!req.memberBranchId) {
    throw new Error("Your account is not assigned to a branch.");
  }

  const branchMembers = await prisma.member.findMany({
    where: {
      organizationId: req.organizationId!,
      branchId: req.memberBranchId,
    },
    select: {
      userId: true,
    },
  });

  return {
    isHQAdmin: false,
    userIds: branchMembers.map((item) => item.userId),
  };
};

const parseDate = (value: unknown): Date | undefined | null => {
  if (value === undefined) return undefined;

  if (typeof value !== "string") return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  return date;
};

/**
 * GET /api/audit-logs
 */
export const getAuditLogs = async (req: Request, res: Response) => {
  try {
    const { userIds } = await getAuditAccess(req);

    const page = getPositiveNumber(req.query.page, 1, 1000000);
    const limit = getPositiveNumber(req.query.limit, 10, 100);

    const action =
      typeof req.query.action === "string"
        ? req.query.action.trim()
        : undefined;

    const entity =
      typeof req.query.entity === "string"
        ? req.query.entity.trim()
        : undefined;

    const performedById =
      typeof req.query.performedById === "string"
        ? req.query.performedById
        : undefined;

    const startDate = parseDate(req.query.startDate);
    const endDate = parseDate(req.query.endDate);

    if (startDate === null || endDate === null) {
      return res.status(400).json({
        message: "Invalid date filter.",
      });
    }

    if (startDate && endDate && startDate > endDate) {
      return res.status(400).json({
        message: "startDate must be earlier than or equal to endDate.",
      });
    }

    if (performedById && userIds && !userIds.includes(performedById)) {
      return res.status(200).json({
        message: "Audit logs retrieved successfully.",
        auditLogs: [],
        pagination: {
          page,
          limit,
          total: 0,
          totalPages: 0,
        },
      });
    }

    const result = await auditLogService.getAuditLogs(req.organizationId!, {
      page,
      limit,
      ...(action && { action }),
      ...(entity && { entity }),
      ...(performedById && { performedById }),
      ...(startDate && { startDate }),
      ...(endDate && { endDate }),
      ...(userIds && { userIds }),
    });

    return res.status(200).json({
      message: "Audit logs retrieved successfully.",
      ...result,
    });
  } catch (error) {
    return res.status(400).json({
      message:
        error instanceof Error
          ? error.message
          : "Failed to retrieve audit logs.",
    });
  }
};

/**
 * GET /api/audit-logs/:id
 */
export const getAuditLogById = async (req: Request, res: Response) => {
  try {
    const { userIds } = await getAuditAccess(req);

    const auditLog = await auditLogService.getAuditLogById(
      getParam(req.params.id),
      req.organizationId!,
      userIds,
    );

    if (!auditLog) {
      return res.status(404).json({
        message: "Audit log not found.",
      });
    }

    return res.status(200).json({
      message: "Audit log retrieved successfully.",
      auditLog,
    });
  } catch (error) {
    return res.status(400).json({
      message:
        error instanceof Error
          ? error.message
          : "Failed to retrieve audit log.",
    });
  }
};
