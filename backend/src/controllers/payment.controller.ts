import type { Request, Response, NextFunction } from "express";
import prisma from "../config/prisma";
import { createPaymentSchema } from "../schemas/payment.schema";
import * as paymentService from "../services/payment.service";
import { recordAudit } from "../lib/audit";

// Check all assigned organization roles.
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

  const assignedRoles = new Set([
    membership.role,
    ...membership.memberRoles.flatMap((item) => [
      item.role,
      item.roleDefinition.name,
    ]),
  ]);

  return assignedRoles.has("HQ_ADMIN");
};

// Determine permitted branch scope.
const getBranchScope = async (
  req: Request,
): Promise<string | undefined | null> => {
  if (await isHQAdmin(req)) return undefined;

  return req.memberBranchId ?? null;
};

export const addPayment = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = createPaymentSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid payment information.",
        errors: parsed.error.flatten(),
      });
    }

    const branchScope = await getBranchScope(req);

    if (branchScope === null) {
      return res.status(403).json({
        message: "You must be assigned to a branch to record payments.",
      });
    }

    const payment = await paymentService.addPayment(
      req.params.saleId as string,
      req.organizationId!,
      parsed.data,
      branchScope,
    );

    await recordAudit(req, {
      action: "CREATE",
      entity: "SALE_PAYMENT",
      entityId: payment.id,
      description: `Recorded payment for sale ${req.params.saleId}`,
      metadata: {
        saleId: req.params.saleId,
        amount: String(payment.amount),
        method: payment.method,
      },
    });

    return res.status(201).json({
      message: "Payment recorded successfully.",
      payment,
    });
  } catch (error) {
    return next(error);
  }
};

export const getSalePayments = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const branchScope = await getBranchScope(req);

    if (branchScope === null) {
      return res.status(403).json({
        message: "You must be assigned to a branch to view payments.",
      });
    }

    const payments = await paymentService.getSalePayments(
      req.params.saleId as string,
      req.organizationId!,
      branchScope,
    );

    return res.status(200).json({
      message: "Payments retrieved successfully.",
      payments,
    });
  } catch (error) {
    return next(error);
  }
};
