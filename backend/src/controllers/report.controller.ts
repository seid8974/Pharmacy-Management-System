import type { Request, Response, NextFunction } from "express";
import prisma from "../config/prisma";
import { reportQuerySchema } from "../schemas/report.schema";
import * as reportService from "../services/report.service";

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
          roleDefinition: { organizationId },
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

const getReportFilters = async (req: Request, res: Response) => {
  const parsed = reportQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    res.status(400).json({
      message: "Invalid report filters.",
      errors: parsed.error.flatten(),
    });

    return null;
  }

  const hqAdmin = await isHQAdmin(req);
  let branchId: string | undefined;

  if (hqAdmin) {
    // HQ_ADMIN can view all branches or select one branch.
    if (parsed.data.branchId) {
      const branch = await reportService.branchBelongsToOrganization(
        parsed.data.branchId,
        req.organizationId!,
      );

      if (!branch) {
        res.status(404).json({
          message: "Branch not found in your organization.",
        });

        return null;
      }

      branchId = parsed.data.branchId;
    }
  } else {
    // Other staff can only view their assigned branch.
    if (!req.memberBranchId) {
      res.status(403).json({
        message: "You must be assigned to a branch to view reports.",
      });

      return null;
    }

    if (parsed.data.branchId && parsed.data.branchId !== req.memberBranchId) {
      res.status(403).json({
        message: "You cannot view reports for another branch.",
      });

      return null;
    }

    branchId = req.memberBranchId;
  }

  return {
    query: parsed.data,
    filters: {
      organizationId: req.organizationId!,
      ...(branchId !== undefined && { branchId }),
      ...(parsed.data.startDate !== undefined && {
        startDate: parsed.data.startDate,
      }),
      ...(parsed.data.endDate !== undefined && {
        endDate: parsed.data.endDate,
      }),
    },
  };
};

// GET /api/reports/dashboard
export const getDashboardReport = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const context = await getReportFilters(req, res);
    if (!context) return;

    const report = await reportService.getDashboardReport(context.filters);

    return res.status(200).json({
      message: "Dashboard report retrieved successfully.",
      report,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/reports/sales
export const getSalesReport = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const context = await getReportFilters(req, res);
    if (!context) return;

    const report = await reportService.getSalesReport(
      context.filters,
      context.query.page,
      context.query.limit,
    );

    return res.status(200).json({
      message: "Sales report retrieved successfully.",
      ...report,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/reports/purchases
export const getPurchasesReport = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const context = await getReportFilters(req, res);
    if (!context) return;

    const report = await reportService.getPurchasesReport(
      context.filters,
      context.query.page,
      context.query.limit,
    );

    return res.status(200).json({
      message: "Purchases report retrieved successfully.",
      ...report,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/reports/profit-loss
export const getProfitLossReport = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const context = await getReportFilters(req, res);
    if (!context) return;

    const report = await reportService.getProfitLossReport(context.filters);

    return res.status(200).json({
      message: "Profit and loss report retrieved successfully.",
      report,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/reports/inventory
export const getInventoryReport = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const context = await getReportFilters(req, res);
    if (!context) return;

    const report = await reportService.getInventoryReport(context.filters);

    return res.status(200).json({
      message: "Inventory report retrieved successfully.",
      report,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/reports/best-selling
export const getBestSellingMedicines = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const context = await getReportFilters(req, res);
    if (!context) return;

    const report = await reportService.getBestSellingMedicines(
      context.filters,
      context.query.page,
      context.query.limit,
    );

    return res.status(200).json({
      message: "Best-selling medicines retrieved successfully.",
      ...report,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/reports/sales-trends
export const getSalesTrends = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const context = await getReportFilters(req, res);
    if (!context) return;

    const trends = await reportService.getSalesTrends(
      context.filters,
      context.query.interval,
    );

    return res.status(200).json({
      message: "Sales trends retrieved successfully.",
      trends,
    });
  } catch (error) {
    return next(error);
  }
};
