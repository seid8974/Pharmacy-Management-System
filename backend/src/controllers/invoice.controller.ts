import type { Request, Response, NextFunction } from "express";
import prisma from "../config/prisma";
import * as invoiceService from "../services/invoice.service";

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
          roleDefinition: {
            select: { name: true },
          },
        },
      },
    },
  });

  if (!membership) return false;

  return (
    membership.role === "HQ_ADMIN" ||
    membership.memberRoles.some(
      (item) => item.roleDefinition.name === "HQ_ADMIN",
    )
  );
};

const getInvoiceBranchScope = async (
  req: Request,
): Promise<string | undefined | null> => {
  if (await isHQAdmin(req)) {
    return undefined;
  }

  // null means this user has no assigned branch.
  if (!req.memberBranchId) {
    return null;
  }

  return req.memberBranchId;
};

export const getInvoices = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));

    const branchScope = await getInvoiceBranchScope(req);

    if (branchScope === null) {
      return res.status(403).json({
        message: "You must be assigned to a branch to access invoices.",
      });
    }

    const result = await invoiceService.getInvoices(
      req.organizationId!,
      branchScope,
      page,
      limit,
    );

    return res.status(200).json({
      message: "Invoices retrieved successfully.",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
};

export const getInvoiceById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const branchScope = await getInvoiceBranchScope(req);

    if (branchScope === null) {
      return res.status(403).json({
        message: "You must be assigned to a branch to access invoices.",
      });
    }

    const invoice = await invoiceService.getInvoiceById(
      req.params.id as string,
      req.organizationId!,
      branchScope,
    );

    return res.status(200).json({
      message: "Invoice retrieved successfully.",
      invoice,
    });
  } catch (error) {
    return next(error);
  }
};
