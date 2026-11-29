import type { Request, Response, NextFunction } from "express";
import prisma from "../config/prisma";
import { createSaleSchema } from "../schemas/sale.schema";
import * as saleService from "../services/sale.service";

import { recordAudit } from "../lib/audit";

// Check all assigned organization roles, not only the primary role.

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
    include: {
      memberRoles: {
        where: {
          roleDefinition: {
            organizationId,
          },
        },
        select: {
          role: true,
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

  const assignedRoles = new Set([
    membership.role,
    ...membership.memberRoles.flatMap((item) => [
      item.role,
      item.roleDefinition.name,
    ]),
  ]);

  return assignedRoles.has("HQ_ADMIN");
};

// Get the branch scope permitted for this staff member.
const getBranchScope = async (
  req: Request,
): Promise<string | undefined | null> => {
  if (await isHQAdmin(req)) {
    // HQ_ADMIN can access all branches.
    return undefined;
  }

  // Other staff can access only their assigned branch.
  return req.memberBranchId ?? null;
};

export const createSale = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = createSaleSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid sale information.",
        errors: parsed.error.flatten(),
      });
    }

    const hqAdmin = await isHQAdmin(req);

    let branchId: string;

    if (hqAdmin) {
      // HQ_ADMIN must explicitly select a branch.
      if (!parsed.data.branchId) {
        return res.status(400).json({
          message: "HQ_ADMIN must select a branch for this sale.",
        });
      }

      branchId = parsed.data.branchId;
    } else {
      // Other staff must use their assigned branch.
      if (!req.memberBranchId) {
        return res.status(403).json({
          message: "You must be assigned to a branch to create sales.",
        });
      }

      if (parsed.data.branchId && parsed.data.branchId !== req.memberBranchId) {
        return res.status(403).json({
          message: "You cannot create sales for another branch.",
        });
      }

      branchId = req.memberBranchId;
    }

    const sale = await saleService.createSale(
      parsed.data,
      req.organizationId!,
      branchId,
      req.authSession!.user.id,
    );

    if (sale) {
      await recordAudit(req, {
        action: "CREATE",
        entity: "SALE",
        entityId: sale.id,
        description: `Completed sale: ${sale.id}`,
        metadata: {
          branchId,
          totalAmount: String(sale.totalAmount),
          paymentStatus: sale.paymentStatus,
        },
      });
    }

    return res.status(201).json({
      message: "Sale completed successfully.",
      sale,
    });
  } catch (error) {
    return next(error);
  }
};

export const getSales = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const branchScope = await getBranchScope(req);

    if (branchScope === null) {
      return res.status(403).json({
        message: "You must be assigned to a branch to view sales.",
      });
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));

    const result = await saleService.getSales(
      req.organizationId!,
      branchScope,
      page,
      limit,
    );

    return res.status(200).json({
      message: "Sales retrieved successfully.",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
};

export const getSaleById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const branchScope = await getBranchScope(req);

    if (branchScope === null) {
      return res.status(403).json({
        message: "You must be assigned to a branch to view sales.",
      });
    }

    const sale = await saleService.getSaleById(
      req.params.id as string,
      req.organizationId!,
      branchScope,
    );

    return res.status(200).json({
      message: "Sale retrieved successfully.",
      sale,
    });
  } catch (error) {
    return next(error);
  }
};
