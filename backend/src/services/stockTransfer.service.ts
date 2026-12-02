import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";
import prisma from "../config/prisma";
import type {
  CreateStockTransferInput,
  StockTransferQueryInput,
  RejectStockTransferInput,
} from "../schemas/stockTransfer.schema";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

// Get the user's branch and roles within the active organization
async function getUserAccess(userId: string, corporationId: string) {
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
    ...membership.memberRoles.map((item) => item.roleDefinition.name),
  ]);

  return {
    isHQAdmin: assignedRoles.has("HQ_ADMIN"),
    branchId: membership.branchId,
  };
}

// Check whether a user can access a branch
async function checkBranchAccess(
  userId: string,
  corporationId: string,
  branchId: string,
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

  if (!access.isHQAdmin && (!access.branchId || access.branchId !== branchId)) {
    throw new Error("You do not have access to this branch.");
  }

  return branch;
}

// Find a transfer belonging to this corporation
async function findTransfer(id: string, corporationId: string) {
  return prisma.stockTransfer.findFirst({
    where: {
      id,
      corporationId,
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

// Update a transfer using its tenant-safe composite unique key
async function updateTransfer(
  id: string,
  corporationId: string,
  fromBranchId: string,
  toBranchId: string,
  data: Parameters<typeof prisma.stockTransfer.update>[0]["data"],
) {
  const result = await prisma.stockTransfer.updateMany({
    where: {
      id,
      corporationId,
      fromBranchId,
      toBranchId,
    },
    data,
  });

  if (result.count !== 1) {
    throw new Error("Stock transfer not found or could not be updated.");
  }

  return prisma.stockTransfer.findFirstOrThrow({
    where: {
      id,
      corporationId,
      fromBranchId,
      toBranchId,
    },
  });
}

// 1. Create a transfer request
export const createStockTransfer = async (
  data: CreateStockTransferInput,
  corporationId: string,
  userId: string,
  auditEvent: AuditOutboxEvent,
) => {
  if (data.fromBranchId === data.toBranchId) {
    throw new Error("Source and destination branches must be different.");
  }

  await checkBranchAccess(userId, corporationId, data.fromBranchId);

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
        corporationId,
        medicine: {
          corporationId,
          isActive: true,
        },
      },
    });

    if (!batch) {
      throw new Error(
        "A source batch does not belong to the selected branch and medicine.",
      );
    }

    if (batch.expiryDate <= new Date()) {
      throw new Error(`Batch ${batch.batchNumber} has expired.`);
    }

    if (batch.quantity < item.quantity) {
      throw new Error(
        `Insufficient stock in batch ${batch.batchNumber}. Available: ${batch.quantity}.`,
      );
    }
  }

  const transferNumber = `TRF-${Date.now()}-${randomUUID().slice(0, 8)}`;
  return prisma.$transaction(async (tx) => {
    const transfer = await tx.stockTransfer.create({
      data: {
        transferNumber,
        status: "REQUESTED",
        corporationId,
        fromBranchId: data.fromBranchId,
        toBranchId: data.toBranchId,
        notes: data.notes ?? null,
      },
    });

    await tx.stockTransferItem.createMany({
      data: data.items.map((item) => ({
        corporationId,
        transferId: transfer.id,
        fromBranchId: data.fromBranchId,
        toBranchId: data.toBranchId,
        medicineId: item.medicineId,
        sourceBatchId: item.sourceBatchId,
        quantity: item.quantity,
      })),
    });

    const createdTransfer = await tx.stockTransfer.findFirstOrThrow({
      where: {
        id: transfer.id,
        corporationId,
        fromBranchId: data.fromBranchId,
        toBranchId: data.toBranchId,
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

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      createdTransfer.id,
      createdTransfer.fromBranchId,
    );

    return createdTransfer;
  });
};

// 2. Get all transfers
export const getAllStockTransfers = async (
  data: StockTransferQueryInput,
  corporationId: string,
  userId: string,
) => {
  const access = await getUserAccess(userId, corporationId);

  if (data.branchId) {
    await checkBranchAccess(userId, corporationId, data.branchId);
  }

  const conditions: Prisma.StockTransferWhereInput[] = [{ corporationId }];

  if (data.status) {
    conditions.push({ status: data.status });
  }

  if (data.branchId) {
    conditions.push({
      OR: [{ fromBranchId: data.branchId }, { toBranchId: data.branchId }],
    });
  } else if (!access.isHQAdmin) {
    if (!access.branchId) {
      throw new Error("Your account is not assigned to a branch.");
    }

    conditions.push({
      OR: [{ fromBranchId: access.branchId }, { toBranchId: access.branchId }],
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
  userId: string,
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
  userId: string,
  auditEvent: AuditOutboxEvent,
) => {
  const transfer = await findTransfer(id, corporationId);

  if (!transfer) {
    throw new Error("Stock transfer not found.");
  }

  await checkBranchAccess(userId, corporationId, transfer.fromBranchId);

  return prisma.$transaction(async (tx) => {
    const result = await tx.stockTransfer.updateMany({
      where: {
        id,
        corporationId,
        fromBranchId: transfer.fromBranchId,
        toBranchId: transfer.toBranchId,
        status: "REQUESTED",
      },
      data: {
        status: "APPROVED",
        approvedAt: new Date(),
      },
    });

    if (result.count !== 1) {
      throw new Error("Transfer is no longer in the requested status.");
    }

    const approvedTransfer = await tx.stockTransfer.findFirstOrThrow({
      where: {
        id,
        corporationId,
        fromBranchId: transfer.fromBranchId,
        toBranchId: transfer.toBranchId,
      },
      include: {
        fromBranch: true,
        toBranch: true,
        items: true,
      },
    });

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      approvedTransfer.id,
      approvedTransfer.fromBranchId,
    );

    return approvedTransfer;
  });
};

// 5. Dispatch a transfer
export const dispatchStockTransfer = async (
  id: string,
  corporationId: string,
  userId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const transfer = await tx.stockTransfer.findFirst({
      where: {
        id,
        corporationId,
      },
      include: {
        items: {
          include: {
            sourceBatch: true,
          },
        },
      },
    });

    if (!transfer) {
      throw new Error("Stock transfer not found.");
    }

    await checkBranchAccess(userId, corporationId, transfer.fromBranchId);

    // Change status first to prevent duplicate dispatch.
    // If a later operation fails, the transaction rolls back.
    const statusUpdate = await tx.stockTransfer.updateMany({
      where: {
        id,
        corporationId,
        status: "APPROVED",
      },
      data: {
        status: "IN_TRANSIT",
        dispatchedAt: new Date(),
      },
    });

    if (statusUpdate.count !== 1) {
      throw new Error("Only approved transfers can be dispatched.");
    }

    for (const item of transfer.items) {
      const batchUpdate = await tx.inventoryBatch.updateMany({
        where: {
          id: item.sourceBatchId,
          branchId: transfer.fromBranchId,
          medicineId: item.medicineId,
          corporationId,
          quantity: { gte: item.quantity },
        },
        data: {
          quantity: { decrement: item.quantity },
        },
      });

      if (batchUpdate.count !== 1) {
        throw new Error(
          `Insufficient stock in batch ${item.sourceBatch.batchNumber}.`,
        );
      }

      const inventoryUpdate = await tx.inventory.updateMany({
        where: {
          branchId: transfer.fromBranchId,
          medicineId: item.medicineId,
          corporationId,
          stockQuantity: { gte: item.quantity },
        },
        data: {
          stockQuantity: { decrement: item.quantity },
        },
      });

      if (inventoryUpdate.count !== 1) {
        throw new Error("Source branch inventory is insufficient or missing.");
      }

      await tx.stockMovement.create({
        data: {
          type: "TRANSFER_OUT",
          quantity: -item.quantity,
          reference: transfer.transferNumber,
          notes: `Transfer to branch ${transfer.toBranchId}`,
          corporationId,
          branchId: transfer.fromBranchId,
          medicineId: item.medicineId,
          batchId: item.sourceBatchId,
        },
      });
    }

    const dispatchedTransfer = await tx.stockTransfer.findFirstOrThrow({
      where: {
        id: transfer.id,
        corporationId,
        fromBranchId: transfer.fromBranchId,
        toBranchId: transfer.toBranchId,
      },
      include: {
        fromBranch: true,
        toBranch: true,
        items: true,
      },
    });

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      dispatchedTransfer.id,
      dispatchedTransfer.fromBranchId,
    );

    return dispatchedTransfer;
  });
};

// 6. Receive a transfer
export const receiveStockTransfer = async (
  id: string,
  corporationId: string,
  userId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const transfer = await tx.stockTransfer.findFirst({
      where: {
        id,
        corporationId,
      },
      include: {
        items: {
          include: {
            sourceBatch: true,
          },
        },
      },
    });

    if (!transfer) {
      throw new Error("Stock transfer not found.");
    }

    await checkBranchAccess(userId, corporationId, transfer.toBranchId);

    // Claim receipt before changing inventory.
    const statusUpdate = await tx.stockTransfer.updateMany({
      where: {
        id,
        corporationId,
        status: "IN_TRANSIT",
      },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
      },
    });

    if (statusUpdate.count !== 1) {
      throw new Error("Only in-transit transfers can be received.");
    }

    for (const item of transfer.items) {
      const sourceBatch = item.sourceBatch;

      const existingBatch = await tx.inventoryBatch.findFirst({
        where: {
          branchId: transfer.toBranchId,
          medicineId: item.medicineId,
          corporationId,
          batchNumber: sourceBatch.batchNumber,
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
            `Destination batch ${sourceBatch.batchNumber} has conflicting batch details.`,
          );
        }

        destinationBatch = await tx.inventoryBatch.update({
          where: {
            id_branchId_medicineId_corporationId: {
              id: existingBatch.id,
              branchId: transfer.toBranchId,
              medicineId: item.medicineId,
              corporationId,
            },
          },
          data: {
            quantity: { increment: item.quantity },
          },
        });
      } else {
        destinationBatch = await tx.inventoryBatch.create({
          data: {
            corporationId,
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

      const inventoryUpdate = await tx.inventory.updateMany({
        where: {
          branchId: transfer.toBranchId,
          medicineId: item.medicineId,
          corporationId,
        },
        data: {
          stockQuantity: { increment: item.quantity },
        },
      });

      if (inventoryUpdate.count === 0) {
        const conflictingInventory = await tx.inventory.findFirst({
          where: {
            branchId: transfer.toBranchId,
            medicineId: item.medicineId,
            corporationId,
          },
        });

        if (conflictingInventory) {
          throw new Error(
            "Destination inventory exists with inconsistent corporation ownership.",
          );
        }

        await tx.inventory.create({
          data: {
            corporationId,
            branchId: transfer.toBranchId,
            medicineId: item.medicineId,
            stockQuantity: item.quantity,
          },
        });
      }

      await tx.stockMovement.create({
        data: {
          type: "TRANSFER_IN",
          quantity: item.quantity,
          reference: transfer.transferNumber,
          notes: `Transfer from branch ${transfer.fromBranchId}`,
          corporationId,
          branchId: transfer.toBranchId,
          medicineId: item.medicineId,
          batchId: destinationBatch.id,
        },
      });

      const itemUpdate = await tx.stockTransferItem.updateMany({
        where: {
          id: item.id,
          corporationId,
          transferId: transfer.id,
        },
        data: {
          destinationBatchId: destinationBatch.id,
        },
      });

      if (itemUpdate.count !== 1) {
        throw new Error("Could not update the stock transfer item.");
      }
    }

    const receivedTransfer = await tx.stockTransfer.findFirstOrThrow({
      where: {
        id: transfer.id,
        corporationId,
        fromBranchId: transfer.fromBranchId,
        toBranchId: transfer.toBranchId,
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

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      receivedTransfer.id,
      receivedTransfer.toBranchId,
    );

    return receivedTransfer;
  });
};

// 7. Reject a transfer
export const rejectStockTransfer = async (
  id: string,
  data: RejectStockTransferInput,
  corporationId: string,
  userId: string,
  auditEvent: AuditOutboxEvent,
) => {
  const transfer = await findTransfer(id, corporationId);

  if (!transfer) {
    throw new Error("Stock transfer not found.");
  }

  await checkBranchAccess(userId, corporationId, transfer.fromBranchId);

  return prisma.$transaction(async (tx) => {
    const result = await tx.stockTransfer.updateMany({
      where: {
        id,
        corporationId,
        fromBranchId: transfer.fromBranchId,
        toBranchId: transfer.toBranchId,
        status: "REQUESTED",
      },
      data: {
        status: "REJECTED",
        notes: data.notes,
      },
    });

    if (result.count !== 1) {
      throw new Error("Only requested transfers can be rejected.");
    }

    const rejectedTransfer = await tx.stockTransfer.findFirstOrThrow({
      where: {
        id,
        corporationId,
        fromBranchId: transfer.fromBranchId,
        toBranchId: transfer.toBranchId,
      },
      include: {
        fromBranch: true,
        toBranch: true,
        items: true,
      },
    });

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      rejectedTransfer.id,
      rejectedTransfer.fromBranchId,
    );

    return rejectedTransfer;
  });
};

// 8. Cancel a transfer
export const cancelStockTransfer = async (
  id: string,
  corporationId: string,
  userId: string,
  auditEvent: AuditOutboxEvent,
) => {
  const transfer = await findTransfer(id, corporationId);

  if (!transfer) {
    throw new Error("Stock transfer not found.");
  }

  await checkBranchAccess(userId, corporationId, transfer.fromBranchId);

  return prisma.$transaction(async (tx) => {
    const result = await tx.stockTransfer.updateMany({
      where: {
        id,
        corporationId,
        fromBranchId: transfer.fromBranchId,
        toBranchId: transfer.toBranchId,
        status: {
          in: ["REQUESTED", "APPROVED"],
        },
      },
      data: {
        status: "CANCELLED",
      },
    });

    if (result.count !== 1) {
      throw new Error("Only requested or approved transfers can be cancelled.");
    }

    const cancelledTransfer = await tx.stockTransfer.findFirstOrThrow({
      where: {
        id,
        corporationId,
        fromBranchId: transfer.fromBranchId,
        toBranchId: transfer.toBranchId,
      },
      include: {
        fromBranch: true,
        toBranch: true,
        items: true,
      },
    });

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      cancelledTransfer.id,
      cancelledTransfer.fromBranchId,
    );

    return cancelledTransfer;
  });
};
