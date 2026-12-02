import { randomUUID } from "node:crypto";
import prisma from "../config/prisma";

import type {
  CreateStockAdjustmentInput,
  StockAdjustmentQueryInput,
} from "../schemas/stockAdjustment.schema";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

/**
 * Resolve the user's branch access from Better Auth membership.
 * HQ_ADMIN can access all active branches in the organization.
 * Other members can access only their assigned active branch.
 */
async function getAdjustmentAccess(
  userId: string,
  corporationId: string,
  requestedBranchId?: string,
) {
  const membership = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId: corporationId,
        userId,
      },
    },
    include: {
      memberRoles: {
        where: {
          roleDefinition: {
            organizationId: corporationId,
          },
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

  if (!membership) {
    throw new Error("You are not a member of this organization.");
  }

  const assignedRoles = new Set([
    membership.role,
    ...membership.memberRoles.flatMap((item) => [
      item.role,
      item.roleDefinition.name,
    ]),
  ]);

  const isHQAdmin = assignedRoles.has("HQ_ADMIN");

  if (isHQAdmin) {
    if (requestedBranchId) {
      const branch = await prisma.branch.findFirst({
        where: {
          id: requestedBranchId,
          corporationId,
          isActive: true,
        },
        select: { id: true },
      });

      if (!branch) {
        throw new Error("Branch not found or inactive.");
      }
    }

    return {
      isHQAdmin: true,
      branchId: requestedBranchId ?? null,
    };
  }

  if (!membership.branchId) {
    throw new Error("You are not assigned to a branch.");
  }

  if (requestedBranchId && requestedBranchId !== membership.branchId) {
    throw new Error("You cannot access another branch's stock adjustments.");
  }

  const branch = await prisma.branch.findFirst({
    where: {
      id: membership.branchId,
      corporationId,
      isActive: true,
    },
    select: { id: true },
  });

  if (!branch) {
    throw new Error("Your assigned branch is unavailable.");
  }

  return {
    isHQAdmin: false,
    branchId: branch.id,
  };
}

export const createStockAdjustment = async (
  data: CreateStockAdjustmentInput,
  corporationId: string,
  userId: string,
  auditEvent: AuditOutboxEvent,
) => {
  await getAdjustmentAccess(userId, corporationId, data.branchId);

  const batchIds = data.items.map((item) => item.batchId);

  if (new Set(batchIds).size !== batchIds.length) {
    throw new Error(
      "The same inventory batch cannot appear more than once in an adjustment.",
    );
  }

  return prisma.$transaction(async (tx) => {
    const adjustmentNumber = `ADJ-${Date.now()}-${randomUUID().slice(0, 8)}`;

    const adjustmentItems: {
      branchId: string;
      corporationId: string;
      medicineId: string;
      batchId: string;
      systemQuantity: number;
      actualQuantity: number;
      difference: number;
      notes?: string | null;
    }[] = [];

    for (const item of data.items) {
      // Confirm the batch, branch, medicine and organization all match.
      const batch = await tx.inventoryBatch.findFirst({
        where: {
          id: item.batchId,
          corporationId,
          branchId: data.branchId,
          medicineId: item.medicineId,
        },
      });

      if (!batch) {
        throw new Error(
          "Inventory batch not found for this medicine, branch and organization.",
        );
      }

      const systemQuantity = batch.quantity;
      const difference = item.actualQuantity - systemQuantity;

      // Optimistic concurrency check: do not overwrite a changed batch.
      const batchUpdate = await tx.inventoryBatch.updateMany({
        where: {
          id: batch.id,
          corporationId,
          branchId: data.branchId,
          medicineId: item.medicineId,
          quantity: systemQuantity,
        },
        data: {
          quantity: item.actualQuantity,
        },
      });

      if (batchUpdate.count !== 1) {
        throw new Error(
          "Batch quantity changed during this adjustment. Please try again.",
        );
      }

      // Update the branch's inventory summary within the same organization.
      if (difference !== 0) {
        const inventoryUpdate = await tx.inventory.updateMany({
          where: {
            corporationId,
            branchId: data.branchId,
            medicineId: item.medicineId,
            ...(difference < 0
              ? { stockQuantity: { gte: Math.abs(difference) } }
              : {}),
          },
          data: {
            stockQuantity: { increment: difference },
          },
        });

        if (inventoryUpdate.count !== 1) {
          throw new Error(
            "Inventory summary could not be updated. Please verify the stock quantity.",
          );
        }
      }

      adjustmentItems.push({
        branchId: data.branchId,
        corporationId,
        medicineId: item.medicineId,
        batchId: item.batchId,
        systemQuantity,
        actualQuantity: item.actualQuantity,
        difference,
        ...(item.notes !== undefined ? { notes: item.notes } : {}),
      });
    }

    const adjustment = await tx.stockAdjustment.create({
      data: {
        adjustmentNumber,
        reason: data.reason,
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
        corporationId,
        branchId: data.branchId,
        items: {
          create: adjustmentItems,
        },
      },
      include: {
        branch: true,
        items: {
          include: {
            medicine: true,
            batch: true,
          },
        },
      },
    });

    // Record every non-zero change in stock movement history.
    for (const item of adjustmentItems) {
      if (item.difference === 0) {
        continue;
      }

      await tx.stockMovement.create({
        data: {
          type: "ADJUSTMENT",
          quantity: item.difference,
          reference: adjustmentNumber,
          notes: [`Reason: ${data.reason}`, item.notes]
            .filter(Boolean)
            .join(" | "),
          corporationId,
          branchId: data.branchId,
          medicineId: item.medicineId,
          batchId: item.batchId,
        },
      });
    }

    await enqueueAuditOutbox(auditEvent, tx, adjustment.id, data.branchId);

    return adjustment;
  });
};

export const getAllStockAdjustments = async (
  data: StockAdjustmentQueryInput,
  corporationId: string,
  userId: string,
) => {
  const access = await getAdjustmentAccess(
    userId,
    corporationId,
    data.branchId,
  );

  const where = {
    corporationId,
    branch: { corporationId },
    ...(access.branchId ? { branchId: access.branchId } : {}),
  };

  const skip = (data.page - 1) * data.limit;

  const [adjustments, total] = await prisma.$transaction([
    prisma.stockAdjustment.findMany({
      where,
      include: {
        branch: true,
        items: {
          include: {
            medicine: true,
            batch: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: data.limit,
    }),
    prisma.stockAdjustment.count({ where }),
  ]);

  return {
    data: adjustments,
    pagination: {
      page: data.page,
      limit: data.limit,
      total,
      totalPages: Math.ceil(total / data.limit),
    },
  };
};

export const getStockAdjustmentById = async (
  id: string,
  corporationId: string,
  userId: string,
) => {
  const adjustment = await prisma.stockAdjustment.findFirst({
    where: {
      id,
      corporationId,
      branch: { corporationId },
    },
    include: {
      branch: true,
      items: {
        include: {
          medicine: true,
          batch: true,
        },
      },
    },
  });

  if (!adjustment) {
    return null;
  }

  await getAdjustmentAccess(userId, corporationId, adjustment.branchId);

  return adjustment;
};
