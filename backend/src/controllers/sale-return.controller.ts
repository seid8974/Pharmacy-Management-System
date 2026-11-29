import type { Request, Response } from "express";
import prisma from "../config/prisma";

import {
  createSaleReturnSchema,
  rejectSaleReturnSchema,
  completeSaleReturnSchema,
} from "../schemas/sale-return.schema";

import * as saleReturnService from "../services/sale-return.service";
import { recordAudit } from "../lib/audit";

const httpError = (message: string, statusCode: number) =>
  Object.assign(new Error(message), { statusCode });

const getErrorStatus = (error: unknown, fallback = 400): number => {
  if (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    typeof error.statusCode === "number" &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
  ) {
    return error.statusCode;
  }

  return fallback;
};

const getParam = (value: string | string[] | undefined): string => {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("Invalid route parameter.");
  }

  return value;
};

const getBranchScope = async (req: Request) => {
  const member = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId: req.organizationId!,
        userId: req.authSession!.user.id,
      },
    },
    include: {
      memberRoles: {
        where: {
          roleDefinition: {
            organizationId: req.organizationId!,
          },
        },
        include: {
          roleDefinition: true,
        },
      },
    },
  });

  if (!member) {
    throw httpError("Organization membership not found.", 403);
  }

  const roles = [
    member.role,
    ...member.memberRoles.map((memberRole) => memberRole.roleDefinition.name),
  ];

  if (roles.includes("HQ_ADMIN")) {
    return undefined;
  }

  if (!req.memberBranchId) {
    throw httpError("You are not assigned to an active branch.", 403);
  }

  return req.memberBranchId;
};

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "An unexpected error occurred.";

export const createSaleReturn = async (req: Request, res: Response) => {
  try {
    const parsed = createSaleReturnSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Validation failed.",
        errors: parsed.error.flatten(),
      });
    }

    const branchId = await getBranchScope(req);

    const saleReturn = await saleReturnService.createSaleReturn(
      parsed.data,
      getParam(req.params.saleId),
      req.organizationId!,
      branchId,
    );

    await recordAudit(req, {
      action: "CREATE",
      entity: "SALE_RETURN",
      entityId: saleReturn.id,
      description: `Created return request for sale ${req.params.saleId}`,
    });

    return res.status(201).json({
      message: "Sale return request created successfully.",
      saleReturn,
    });
  } catch (error) {
    return res.status(getErrorStatus(error)).json({
      message: getErrorMessage(error),
    });
  }
};

export const getSaleReturns = async (req: Request, res: Response) => {
  try {
    const branchId = await getBranchScope(req);

    const saleReturns = await saleReturnService.getSaleReturns(
      req.organizationId!,
      branchId,
    );

    return res.status(200).json({
      message: "Sale returns retrieved successfully.",
      saleReturns,
    });
  } catch (error) {
    return res.status(getErrorStatus(error)).json({
      message: getErrorMessage(error),
    });
  }
};

export const getSaleReturnById = async (req: Request, res: Response) => {
  try {
    const branchId = await getBranchScope(req);

    const saleReturn = await saleReturnService.getSaleReturnById(
      getParam(req.params.id),
      req.organizationId!,
      branchId,
    );

    return res.status(200).json({
      message: "Sale return retrieved successfully.",
      saleReturn,
    });
  } catch (error) {
    return res.status(getErrorStatus(error, 404)).json({
      message: getErrorMessage(error),
    });
  }
};

export const approveSaleReturn = async (req: Request, res: Response) => {
  try {
    const branchId = await getBranchScope(req);

    const saleReturn = await saleReturnService.approveSaleReturn(
      getParam(req.params.id),
      req.organizationId!,
      branchId,
    );

    await recordAudit(req, {
      action: "APPROVE",
      entity: "SALE_RETURN",
      entityId: saleReturn.id,
      description: `Approved sale return ${saleReturn.id}`,
    });

    return res.status(200).json({
      message: "Sale return approved successfully.",
      saleReturn,
    });
  } catch (error) {
    return res.status(getErrorStatus(error)).json({
      message: getErrorMessage(error),
    });
  }
};

export const rejectSaleReturn = async (req: Request, res: Response) => {
  try {
    const parsed = rejectSaleReturnSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Validation failed.",
        errors: parsed.error.flatten(),
      });
    }

    const branchId = await getBranchScope(req);

    const saleReturn = await saleReturnService.rejectSaleReturn(
      getParam(req.params.id),
      req.organizationId!,
      parsed.data,
      branchId,
    );

    await recordAudit(req, {
      action: "REJECT",
      entity: "SALE_RETURN",
      entityId: saleReturn.id,
      description: `Rejected sale return ${saleReturn.id}`,
    });

    return res.status(200).json({
      message: "Sale return rejected successfully.",
      saleReturn,
    });
  } catch (error) {
    return res.status(getErrorStatus(error)).json({
      message: getErrorMessage(error),
    });
  }
};

export const completeSaleReturn = async (req: Request, res: Response) => {
  try {
    const parsed = completeSaleReturnSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Validation failed.",
        errors: parsed.error.flatten(),
      });
    }

    const branchId = await getBranchScope(req);

    const saleReturn = await saleReturnService.completeSaleReturn(
      getParam(req.params.id),
      req.organizationId!,
      parsed.data,
      branchId,
    );

    await recordAudit(req, {
      action: "COMPLETE",
      entity: "SALE_RETURN",
      entityId: saleReturn.id,
      description: `Completed sale return ${saleReturn.id}`,
    });

    return res.status(200).json({
      message: "Sale return completed successfully.",
      saleReturn,
    });
  } catch (error) {
    return res.status(getErrorStatus(error)).json({
      message: getErrorMessage(error),
    });
  }
};
