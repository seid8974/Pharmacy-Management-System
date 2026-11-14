import { randomUUID } from "node:crypto";
import prisma from "../config/prisma";

import type {
  CreateStockAdjustmentInput,
  StockAdjustmentQueryInput,
} from "../schemas/stockAdjustment.schema";

async function checkBranchAccess(
  userId: string,
  corporationId: string,
  branchId: string,
) {
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: true },
  });

  const isHQAdmin = userRoles.some((item) => item.role.name === "HQ_ADMIN");

  const branch = await prisma.branch.findFirst({
    where: {
      id: branchId,
      corporationId,
      isActive: true,
    },
  });

  if (!branch) {
    throw new Error("Branch not found or inactive.");
  }

  if (isHQAdmin) {
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { branchId: true },
  });

  if (!user?.branchId || user.branchId !== branchId) {
    throw new Error("You cannot access this branch.");
  }
}

export const createStockAdjustment = async (
  data: CreateStockAdjustmentInput,
  corporationId: string,
  userId: string,
) => {
  await checkBranchAccess(userId, corporationId, data.branchId);

  const batchIds = data.items.map((item) => item.batchId);

  if (new Set(batchIds).size !== batchIds.length) {
    throw new Error(
      "The same inventory batch cannot appear more than once in an adjustment.",
    );
  }

  return prisma.$transaction(async (tx) => {
    const adjustmentNumber = `ADJ-${Date.now()}-${randomUUID().slice(0, 8)}`;

    const adjustmentItems: {
      medicineId: string;
      batchId: string;
      systemQuantity: number;
      actualQuantity: number;
      difference: number;
      notes?: string | null;
    }[] = [];

    for (const item of data.items) {
      const batch = await tx.inventoryBatch.findFirst({
        where: {
          id: item.batchId,
          branchId: data.branchId,
          medicineId: item.medicineId,
          medicine: { corporationId },
        },
      });

      if (!batch) {
        throw new Error(
          "Inventory batch not found for this medicine and branch.",
        );
      }

      const systemQuantity = batch.quantity;
      const difference = item.actualQuantity - systemQuantity;

      // Update the batch only if its quantity has not changed
      // since we read it.
      const batchUpdate = await tx.inventoryBatch.updateMany({
        where: {
          id: batch.id,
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

      // Update the branch's inventory summary.
      if (difference !== 0) {
        const inventoryUpdate = await tx.inventory.updateMany({
          where: {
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

    // Record every non-zero change in the stock movement history.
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
          branchId: data.branchId,
          medicineId: item.medicineId,
          batchId: item.batchId,
        },
      });
    }

    return adjustment;
  });
};

export const getAllStockAdjustments = async (
  data: StockAdjustmentQueryInput,
  corporationId: string,
  userId: string,
) => {
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: true },
  });

  const isHQAdmin = userRoles.some((item) => item.role.name === "HQ_ADMIN");

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { branchId: true },
  });

  if (!isHQAdmin && !user?.branchId) {
    throw new Error("You are not assigned to a branch.");
  }

  if (!isHQAdmin && data.branchId && data.branchId !== user!.branchId) {
    throw new Error("You cannot access another branch's adjustments.");
  }

  const where = {
    branch: { corporationId },
    ...(isHQAdmin
      ? data.branchId
        ? { branchId: data.branchId }
        : {}
      : { branchId: user!.branchId! }),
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

  await checkBranchAccess(userId, corporationId, adjustment.branchId);

  return adjustment;
};
