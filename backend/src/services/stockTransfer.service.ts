
import { randomUUID } from "crypto";
import prisma from "../config/prisma";
import type {
  CreateStockTransferInput,
  StockTransferQueryInput,
  RejectStockTransferInput,
} from "../schemas/stockTransfer.schema";

// Get user's branch and role information
async function getUserAccess(userId: string, corporationId: string) {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      corporationId,
    },
    select: {
      branchId: true,
      userRoles: {
        include: {
          role: {
            select: { name: true },
          },
        },
      },
    },
  });

  if (!user) {
    throw new Error("User not found in this corporation.");
  }

  const isHQAdmin = user.userRoles.some(
    (userRole) => userRole.role.name === "HQ_ADMIN"
  );

  return {
    isHQAdmin,
    branchId: user.branchId,
  };
}

// Check whether a user can access a branch
async function checkBranchAccess(
  userId: string,
  corporationId: string,
  branchId: string
) {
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

  const access = await getUserAccess(userId, corporationId);

  if (!access.isHQAdmin && access.branchId !== branchId) {
    throw new Error("You do not have access to this branch.");
  }

  return branch;
}

// Find a transfer belonging to this corporation
async function findTransfer(
  id: string,
  corporationId: string
) {
  return prisma.stockTransfer.findFirst({
    where: {
      id,
      fromBranch: { corporationId },
      toBranch: { corporationId },
    },
    include: {
      fromBranch: true,
      toBranch: true,
      items: {
        include: {
          medicine: true,
          sourceBatch: true,
          destinationBatch: true,
        },
      },
    },
  });
}

// 1. Create a transfer request
export const createStockTransfer = async (
  data: CreateStockTransferInput,
  corporationId: string,
  userId: string
) => {
  if (data.fromBranchId === data.toBranchId) {
    throw new Error("Source and destination branches must be different.");
  }

  await checkBranchAccess(
    userId,
    corporationId,
    data.fromBranchId
  );

  const destinationBranch = await prisma.branch.findFirst({
    where: {
      id: data.toBranchId,
      corporationId,
      isActive: true,
    },
  });

  if (!destinationBranch) {
    throw new Error("Destination branch not found or inactive.");
  }

  const batchIds = data.items.map((item) => item.sourceBatchId);

  if (new Set(batchIds).size !== batchIds.length) {
    throw new Error("The same source batch cannot appear more than once.");
  }

  for (const item of data.items) {
    const batch = await prisma.inventoryBatch.findFirst({
      where: {
        id: item.sourceBatchId,
        branchId: data.fromBranchId,
        medicineId: item.medicineId,
        medicine: {
          corporationId,
          isActive: true,
        },
      },
    });

    if (!batch) {
      throw new Error(
        "A source batch does not belong to the selected branch and medicine."
      );
    }

    if (batch.expiryDate <= new Date()) {
      throw new Error(
        `Batch ${batch.batchNumber} has expired.`
      );
    }

    if (batch.quantity < item.quantity) {
      throw new Error(
        `Insufficient stock in batch ${batch.batchNumber}. Available: ${batch.quantity}.`
      );
    }
  }

  const transferNumber =
    `TRF-${Date.now()}-${randomUUID().slice(0, 8)}`;

  return prisma.stockTransfer.create({
    data: {
      transferNumber,
      status: "REQUESTED",
      fromBranchId: data.fromBranchId,
      toBranchId: data.toBranchId,
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
      items: {
        create: data.items.map((item) => ({
          medicineId: item.medicineId,
          sourceBatchId: item.sourceBatchId,
          quantity: item.quantity,
        })),
      },
    },
    include: {
      fromBranch: true,
      toBranch: true,
      items: {
        include: {
          medicine: true,
          sourceBatch: true,
        },
      },
    },
  });
};

// 2. Get all transfers
export const getAllStockTransfers = async (
  data: StockTransferQueryInput,
  corporationId: string,
  userId: string
) => {
  const access = await getUserAccess(userId, corporationId);

  if (data.branchId) {
    await checkBranchAccess(userId, corporationId, data.branchId);
  }

  const conditions: any[] = [
    {
      fromBranch: { corporationId },
      toBranch: { corporationId },
    },
  ];

  if (data.status) {
    conditions.push({ status: data.status });
  }

  if (data.branchId) {
    conditions.push({
      OR: [
        { fromBranchId: data.branchId },
        { toBranchId: data.branchId },
      ],
    });
  } else if (!access.isHQAdmin) {
    if (!access.branchId) {
      throw new Error("Your account is not assigned to a branch.");
    }

    conditions.push({
      OR: [
        { fromBranchId: access.branchId },
        { toBranchId: access.branchId },
      ],
    });
  }

  const where = { AND: conditions };

  const skip = (data.page - 1) * data.limit;

  const [transfers, total] = await prisma.$transaction([
    prisma.stockTransfer.findMany({
      where,
      include: {
        fromBranch: true,
        toBranch: true,
        items: {
          include: {
            medicine: true,
            sourceBatch: true,
            destinationBatch: true,
          },
        },
      },
      orderBy: { requestedAt: "desc" },
      skip,
      take: data.limit,
    }),
    prisma.stockTransfer.count({ where }),
  ]);

  return {
    transfers,
    pagination: {
      page: data.page,
      limit: data.limit,
      total,
      totalPages: Math.ceil(total / data.limit),
    },
  };
};

// 3. Get one transfer
export const getStockTransferById = async (
  id: string,
  corporationId: string,
  userId: string
) => {
  const transfer = await findTransfer(id, corporationId);

  if (!transfer) return null;

  const access = await getUserAccess(userId, corporationId);

  if (
    !access.isHQAdmin &&
    access.branchId !== transfer.fromBranchId &&
    access.branchId !== transfer.toBranchId
  ) {
    throw new Error("You do not have access to this transfer.");
  }

  return transfer;
};

// 4. Approve a transfer
export const approveStockTransfer = async (
  id: string,
  corporationId: string,
  userId: string
) => {
  const transfer = await findTransfer(id, corporationId);

  if (!transfer) throw new Error("Stock transfer not found.");

  await checkBranchAccess(
    userId,
    corporationId,
    transfer.fromBranchId
  );

  if (transfer.status !== "REQUESTED") {
    throw new Error("Only requested transfers can be approved.");
  }

  return prisma.stockTransfer.update({
    where: { id },
    data: {
      status: "APPROVED",
      approvedAt: new Date(),
    },
  });
};

// 5. Dispatch a transfer
export const dispatchStockTransfer = async (
  id: string,
  corporationId: string,
  userId: string
) => {
  return prisma.$transaction(async (tx) => {
    const transfer = await tx.stockTransfer.findFirst({
      where: {
        id,
        fromBranch: { corporationId },
        toBranch: { corporationId },
      },
      include: {
        items: { include: { sourceBatch: true } },
      },
    });

    if (!transfer) throw new Error("Stock transfer not found.");

    await checkBranchAccess(
      userId,
      corporationId,
      transfer.fromBranchId
    );

    if (transfer.status !== "APPROVED") {
      throw new Error("Only approved transfers can be dispatched.");
    }

    for (const item of transfer.items) {
      const batchUpdate = await tx.inventoryBatch.updateMany({
        where: {
          id: item.sourceBatchId,
          branchId: transfer.fromBranchId,
          medicineId: item.medicineId,
          quantity: { gte: item.quantity },
        },
        data: {
          quantity: { decrement: item.quantity },
        },
      });

      if (batchUpdate.count !== 1) {
        throw new Error(
          `Insufficient stock in batch ${item.sourceBatch.batchNumber}.`
        );
      }

      const inventoryUpdate = await tx.inventory.updateMany({
        where: {
          branchId: transfer.fromBranchId,
          medicineId: item.medicineId,
          stockQuantity: { gte: item.quantity },
        },
        data: {
          stockQuantity: { decrement: item.quantity },
        },
      });

      if (inventoryUpdate.count !== 1) {
        throw new Error(
          "Source branch inventory is insufficient or missing."
        );
      }

      await tx.stockMovement.create({
        data: {
          type: "TRANSFER_OUT",
          quantity: -item.quantity,
          reference: transfer.transferNumber,
          notes: `Transfer to branch ${transfer.toBranchId}`,
          branchId: transfer.fromBranchId,
          medicineId: item.medicineId,
          batchId: item.sourceBatchId,
        },
      });
    }

    return tx.stockTransfer.update({
      where: { id },
      data: {
        status: "IN_TRANSIT",
        dispatchedAt: new Date(),
      },
    });
  });
};

// 6. Receive a transfer
export const receiveStockTransfer = async (
  id: string,
  corporationId: string,
  userId: string
) => {
  return prisma.$transaction(async (tx) => {
    const transfer = await tx.stockTransfer.findFirst({
      where: {
        id,
        fromBranch: { corporationId },
        toBranch: { corporationId },
      },
      include: {
        items: { include: { sourceBatch: true } },
      },
    });

    if (!transfer) throw new Error("Stock transfer not found.");

    await checkBranchAccess(
      userId,
      corporationId,
      transfer.toBranchId
    );

    if (transfer.status !== "IN_TRANSIT") {
      throw new Error("Only in-transit transfers can be received.");
    }

    for (const item of transfer.items) {
      const sourceBatch = item.sourceBatch;

      const existingBatch = await tx.inventoryBatch.findUnique({
        where: {
          branchId_medicineId_batchNumber: {
            branchId: transfer.toBranchId,
            medicineId: item.medicineId,
            batchNumber: sourceBatch.batchNumber,
          },
        },
      });

      let destinationBatch;

      if (existingBatch) {
        if (
          existingBatch.expiryDate.getTime() !==
            sourceBatch.expiryDate.getTime() ||
          existingBatch.purchasePrice.toString() !==
            sourceBatch.purchasePrice.toString() ||
          existingBatch.sellingPrice?.toString() !==
            sourceBatch.sellingPrice?.toString()
        ) {
          throw new Error(
            `Destination batch ${sourceBatch.batchNumber} has conflicting batch details.`
          );
        }

        destinationBatch = await tx.inventoryBatch.update({
          where: { id: existingBatch.id },
          data: {
            quantity: { increment: item.quantity },
          },
        });
      } else {
        destinationBatch = await tx.inventoryBatch.create({
          data: {
            batchNumber: sourceBatch.batchNumber,
            quantity: item.quantity,
            purchasePrice: sourceBatch.purchasePrice,
            sellingPrice: sourceBatch.sellingPrice,
            manufacturingDate: sourceBatch.manufacturingDate,
            expiryDate: sourceBatch.expiryDate,
            branchId: transfer.toBranchId,
            medicineId: item.medicineId,
          },
        });
      }

      await tx.inventory.upsert({
        where: {
          branchId_medicineId: {
            branchId: transfer.toBranchId,
            medicineId: item.medicineId,
          },
        },
        update: {
          stockQuantity: { increment: item.quantity },
        },
        create: {
          branchId: transfer.toBranchId,
          medicineId: item.medicineId,
          stockQuantity: item.quantity,
        },
      });

      await tx.stockMovement.create({
        data: {
          type: "TRANSFER_IN",
          quantity: item.quantity,
          reference: transfer.transferNumber,
          notes: `Transfer from branch ${transfer.fromBranchId}`,
          branchId: transfer.toBranchId,
          medicineId: item.medicineId,
          batchId: destinationBatch.id,
        },
      });

      await tx.stockTransferItem.update({
        where: { id: item.id },
        data: {
          destinationBatchId: destinationBatch.id,
        },
      });
    }

    return tx.stockTransfer.update({
      where: { id },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
      },
    });
  });
};

// 7. Reject a transfer
export const rejectStockTransfer = async (
  id: string,
  data: RejectStockTransferInput,
  corporationId: string,
  userId: string
) => {
  const transfer = await findTransfer(id, corporationId);

  if (!transfer) throw new Error("Stock transfer not found.");

  await checkBranchAccess(
    userId,
    corporationId,
    transfer.fromBranchId
  );

  if (transfer.status !== "REQUESTED") {
    throw new Error("Only requested transfers can be rejected.");
  }

  return prisma.stockTransfer.update({
    where: { id },
    data: {
      status: "REJECTED",
      notes: data.notes,
    },
  });
};

// 8. Cancel a transfer
export const cancelStockTransfer = async (
  id: string,
  corporationId: string,
  userId: string
) => {
  const transfer = await findTransfer(id, corporationId);

  if (!transfer) throw new Error("Stock transfer not found.");

  await checkBranchAccess(
    userId,
    corporationId,
    transfer.fromBranchId
  );

  if (!["REQUESTED", "APPROVED"].includes(transfer.status)) {
    throw new Error(
      "Only requested or approved transfers can be cancelled."
    );
  }

  return prisma.stockTransfer.update({
    where: { id },
    data: { status: "CANCELLED" },
  });
};
