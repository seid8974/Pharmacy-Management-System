import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "../config/prisma";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

import type {
  CreatePurchaseInput,
  CreatePurchasePaymentInput,
  ReceivePurchaseInput,
  UpdatePurchaseInput,
} from "../schemas/purchase.schema";

// ==========================================
// PURCHASE ACCESS
// ==========================================

// Supports both the main Prisma client and transaction client.
type PurchaseAccessDb = Pick<typeof prisma, "member" | "branch">;

const getPurchaseAccess = async (
  db: PurchaseAccessDb,
  corporationId: string,
  userId: string,
) => {
  const membership = await db.member.findUnique({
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
    return {
      isHQAdmin: true,
      branchId: null as string | null,
    };
  }

  if (!membership.branchId) {
    throw new Error("You are not assigned to a branch.");
  }

  const branch = await db.branch.findFirst({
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
};

// ==========================================
// CREATE PURCHASE
// ==========================================

export const createPurchase = async (
  data: CreatePurchaseInput,
  corporationId: string,
  userId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const access = await getPurchaseAccess(tx, corporationId, userId);

    // Verify requested branch access.
    if (!access.isHQAdmin && access.branchId !== data.branchId) {
      throw new Error("You are not allowed to access this branch.");
    }

    // Verify branch belongs to organization.
    const branch = await tx.branch.findFirst({
      where: {
        id: data.branchId,
        corporationId,
        isActive: true,
      },
    });

    if (!branch) {
      throw new Error("Branch not found or inactive.");
    }

    // Verify supplier.
    const supplier = await tx.supplier.findFirst({
      where: {
        id: data.supplierId,
        corporationId,
        isActive: true,
      },
    });

    if (!supplier) {
      throw new Error("Supplier not found or inactive.");
    }

    // Verify medicines.
    const medicineIds = data.items.map((item) => item.medicineId);

    const medicines = await tx.medicine.findMany({
      where: {
        id: { in: medicineIds },
        corporationId,
        isActive: true,
      },
    });

    if (medicines.length !== new Set(medicineIds).size) {
      throw new Error("One or more medicines are invalid or inactive.");
    }

    // Calculate subtotal.
    const subtotal = data.items.reduce(
      (total, item) =>
        total.add(new Prisma.Decimal(item.unitCost).mul(item.quantity)),
      new Prisma.Decimal(0),
    );

    const taxAmount = new Prisma.Decimal(data.taxAmount ?? 0);
    const discount = new Prisma.Decimal(data.discount ?? 0);

    const totalAmount = subtotal.add(taxAmount).sub(discount);

    if (totalAmount.lessThan(0)) {
      throw new Error("Discount cannot exceed subtotal plus tax.");
    }

    const purchaseNumber = `PUR-${Date.now()}-${randomUUID().slice(0, 8)}`;

    const purchase = await tx.purchase.create({
      data: {
        purchaseNumber,
        corporationId,
        branchId: data.branchId,
        supplierId: data.supplierId,

        ...(data.invoiceNumber !== undefined && {
          invoiceNumber: data.invoiceNumber,
        }),

        ...(data.purchaseDate !== undefined && {
          purchaseDate: data.purchaseDate,
        }),

        subtotal,
        taxAmount,
        discount,
        totalAmount,

        ...(data.notes !== undefined && {
          notes: data.notes,
        }),

        items: {
          create: data.items.map((item) => ({
            medicineId: item.medicineId,
            batchNumber: item.batchNumber,
            expiryDate: item.expiryDate,
            quantity: item.quantity,
            unitCost: new Prisma.Decimal(item.unitCost),

            ...(item.sellingPrice != null && {
              sellingPrice: new Prisma.Decimal(item.sellingPrice),
            }),
          })),
        },
      },
      include: {
        supplier: true,
        branch: true,
        items: {
          include: { medicine: true },
        },
      },
    });

    await enqueueAuditOutbox(auditEvent, tx, purchase.id, purchase.branchId);

    return purchase;
  });
};

// ==========================================
// GET ALL PURCHASES
// ==========================================

export const getAllPurchases = async (
  corporationId: string,
  userId: string,
) => {
  const access = await getPurchaseAccess(prisma, corporationId, userId);

  const purchases = await prisma.purchase.findMany({
    where: {
      corporationId,
      ...(!access.isHQAdmin && {
        branchId: access.branchId!,
      }),
    },
    include: {
      supplier: true,
      branch: true,
      items: {
        include: { medicine: true },
      },
      payments: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return purchases;
};

// ==========================================
// GET PURCHASE BY ID
// ==========================================

export const getPurchaseById = async (
  id: string,
  corporationId: string,
  userId: string,
) => {
  const access = await getPurchaseAccess(prisma, corporationId, userId);

  const purchase = await prisma.purchase.findFirst({
    where: {
      id,
      corporationId,
      ...(!access.isHQAdmin && {
        branchId: access.branchId!,
      }),
    },
    include: {
      supplier: true,
      branch: true,
      items: {
        include: { medicine: true },
      },
      payments: true,
    },
  });

  if (!purchase) {
    throw new Error("Purchase not found.");
  }

  return purchase;
};

// ==========================================
// UPDATE PURCHASE
// ==========================================

export const updatePurchase = async (
  id: string,
  data: UpdatePurchaseInput,
  corporationId: string,
  userId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const access = await getPurchaseAccess(tx, corporationId, userId);

    const purchase = await tx.purchase.findFirst({
      where: {
        id,
        corporationId,
        ...(!access.isHQAdmin && {
          branchId: access.branchId!,
        }),
      },
    });

    if (!purchase) {
      throw new Error("Purchase not found.");
    }

    if (purchase.status !== "DRAFT") {
      throw new Error("Only draft purchases can be updated.");
    }

    const taxAmount =
      data.taxAmount !== undefined
        ? new Prisma.Decimal(data.taxAmount)
        : purchase.taxAmount;

    const discount =
      data.discount !== undefined
        ? new Prisma.Decimal(data.discount)
        : purchase.discount;

    const totalAmount = purchase.subtotal.add(taxAmount).sub(discount);

    if (totalAmount.lessThan(0)) {
      throw new Error("Discount cannot exceed subtotal plus tax.");
    }

    const updatedPurchase = await tx.purchase.update({
      where: {
        id_corporationId: {
          id,
          corporationId,
        },
        ...(!access.isHQAdmin && { branchId: access.branchId! }),
        status: "DRAFT",
      },
      data: {
        ...(data.invoiceNumber !== undefined && {
          invoiceNumber: data.invoiceNumber,
        }),

        ...(data.purchaseDate !== undefined && {
          purchaseDate: data.purchaseDate,
        }),

        taxAmount,
        discount,
        totalAmount,

        ...(data.notes !== undefined && {
          notes: data.notes,
        }),
      },
      include: {
        supplier: true,
        branch: true,
        items: {
          include: { medicine: true },
        },
        payments: true,
      },
    });

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      updatedPurchase.id,
      updatedPurchase.branchId,
    );

    return updatedPurchase;
  });
};

// ==========================================
// ORDER PURCHASE
// ==========================================

export const orderPurchase = async (
  id: string,
  corporationId: string,
  userId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const access = await getPurchaseAccess(tx, corporationId, userId);

    const purchase = await tx.purchase.findFirst({
      where: {
        id,
        corporationId,
        ...(!access.isHQAdmin && {
          branchId: access.branchId!,
        }),
      },
    });

    if (!purchase) {
      throw new Error("Purchase not found.");
    }

    if (purchase.status !== "DRAFT") {
      throw new Error("Only draft purchases can be ordered.");
    }

    const updatedPurchase = await tx.purchase.update({
      where: {
        id_corporationId: {
          id,
          corporationId,
        },
        ...(!access.isHQAdmin && { branchId: access.branchId! }),
        status: "DRAFT",
      },
      data: {
        status: "ORDERED",
      },
      include: {
        supplier: true,
        branch: true,
        items: {
          include: { medicine: true },
        },
        payments: true,
      },
    });

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      updatedPurchase.id,
      updatedPurchase.branchId,
    );

    return updatedPurchase;
  });
};

// ==========================================
// RECEIVE PURCHASE
// ==========================================

export const receivePurchase = async (
  id: string,
  data: ReceivePurchaseInput,
  corporationId: string,
  userId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    // Use transaction client for authorization.
    const access = await getPurchaseAccess(tx, corporationId, userId);

    const purchase = await tx.purchase.findFirst({
      where: {
        id,
        corporationId,
        ...(!access.isHQAdmin && {
          branchId: access.branchId!,
        }),
      },
      include: { items: true },
    });

    if (!purchase) {
      throw new Error("Purchase not found.");
    }

    if (
      purchase.status !== "ORDERED" &&
      purchase.status !== "PARTIALLY_RECEIVED"
    ) {
      throw new Error("This purchase cannot receive medicines.");
    }

    // Prevent duplicate item IDs.
    const itemIds = data.items.map((item) => item.purchaseItemId);

    if (new Set(itemIds).size !== itemIds.length) {
      throw new Error("Duplicate purchase items are not allowed.");
    }

    for (const receivedItem of data.items) {
      const purchaseItem = purchase.items.find(
        (item) => item.id === receivedItem.purchaseItemId,
      );

      if (!purchaseItem) {
        throw new Error("Purchase item not found.");
      }

      const remainingQuantity =
        purchaseItem.quantity - purchaseItem.receivedQuantity;

      if (receivedItem.quantityToReceive > remainingQuantity) {
        throw new Error(
          `You can only receive ${remainingQuantity} more units for batch ${purchaseItem.batchNumber}.`,
        );
      }

      if (purchaseItem.expiryDate <= new Date()) {
        throw new Error(`Batch ${purchaseItem.batchNumber} has expired.`);
      }

      // Find existing inventory batch.
      const existingBatch = await tx.inventoryBatch.findFirst({
        where: {
          corporationId,
          branchId: purchase.branchId,
          medicineId: purchaseItem.medicineId,
          batchNumber: purchaseItem.batchNumber,
        },
      });

      if (
        existingBatch &&
        (!existingBatch.purchasePrice.equals(purchaseItem.unitCost) ||
          existingBatch.expiryDate.getTime() !==
            purchaseItem.expiryDate.getTime())
      ) {
        throw new Error(
          `Batch ${purchaseItem.batchNumber} already exists with different cost or expiry information.`,
        );
      }

      // Create or increase inventory batch.
      let batchId: string;

      if (existingBatch) {
        const batchUpdate = await tx.inventoryBatch.updateMany({
          where: {
            id: existingBatch.id,
            corporationId,
            branchId: purchase.branchId,
            medicineId: purchaseItem.medicineId,
          },
          data: {
            quantity: {
              increment: receivedItem.quantityToReceive,
            },
            ...(purchaseItem.sellingPrice != null && {
              sellingPrice: purchaseItem.sellingPrice,
            }),
          },
        });

        if (batchUpdate.count !== 1) {
          throw new Error("Inventory batch changed during purchase receipt.");
        }

        batchId = existingBatch.id;
      } else {
        const batch = await tx.inventoryBatch.create({
          data: {
            corporationId: purchase.corporationId,
            branchId: purchase.branchId,
            medicineId: purchaseItem.medicineId,
            batchNumber: purchaseItem.batchNumber,
            quantity: receivedItem.quantityToReceive,
            purchasePrice: purchaseItem.unitCost,
            expiryDate: purchaseItem.expiryDate,
            sellingPrice: purchaseItem.sellingPrice,
          },
        });

        batchId = batch.id;
      }

      // Update inventory summary.
      const existingInventory = await tx.inventory.findFirst({
        where: {
          corporationId,
          branchId: purchase.branchId,
          medicineId: purchaseItem.medicineId,
        },
      });

      if (existingInventory) {
        const inventoryUpdate = await tx.inventory.updateMany({
          where: {
            id: existingInventory.id,
            corporationId,
            branchId: purchase.branchId,
            medicineId: purchaseItem.medicineId,
          },
          data: {
            stockQuantity: {
              increment: receivedItem.quantityToReceive,
            },
          },
        });

        if (inventoryUpdate.count !== 1) {
          throw new Error("Inventory changed during purchase receipt.");
        }
      } else {
        await tx.inventory.create({
          data: {
            corporationId: purchase.corporationId,
            branchId: purchase.branchId,
            medicineId: purchaseItem.medicineId,
            stockQuantity: receivedItem.quantityToReceive,
          },
        });
      }

      // Record stock movement.
      await tx.stockMovement.create({
        data: {
          type: "PURCHASE",
          quantity: receivedItem.quantityToReceive,
          reference: purchase.purchaseNumber,
          notes: `Received from supplier: ${purchase.supplierId}`,
          corporationId: purchase.corporationId,
          branchId: purchase.branchId,
          medicineId: purchaseItem.medicineId,
          batchId,
        },
      });

      // Update received quantity.
      const itemUpdate = await tx.purchaseItem.updateMany({
        where: {
          id: purchaseItem.id,
          purchaseId: id,
          corporationId,
          receivedQuantity: {
            lte: purchaseItem.quantity - receivedItem.quantityToReceive,
          },
        },
        data: {
          receivedQuantity: {
            increment: receivedItem.quantityToReceive,
          },
        },
      });

      if (itemUpdate.count !== 1) {
        throw new Error("Purchase quantity changed during receipt.");
      }
    }

    // Get updated purchase item quantities.
    const updatedItems = await tx.purchaseItem.findMany({
      where: { purchaseId: id, corporationId },
    });

    const allReceived = updatedItems.every(
      (item) => item.receivedQuantity === item.quantity,
    );

    const anyReceived = updatedItems.some((item) => item.receivedQuantity > 0);

    // Update purchase status.
    const updatedPurchase = await tx.purchase.update({
      where: {
        id_corporationId: {
          id,
          corporationId,
        },
        branchId: purchase.branchId,
        status: {
          in: ["ORDERED", "PARTIALLY_RECEIVED"],
        },
      },
      data: {
        status: allReceived
          ? "RECEIVED"
          : anyReceived
            ? "PARTIALLY_RECEIVED"
            : "ORDERED",
      },
      include: {
        supplier: true,
        branch: true,
        items: {
          include: { medicine: true },
        },
        payments: true,
      },
    });

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      updatedPurchase.id,
      updatedPurchase.branchId,
    );

    return updatedPurchase;
  },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};

// ==========================================
// CREATE PURCHASE PAYMENT
// ==========================================

export const createPurchasePayment = async (
  purchaseId: string,
  data: CreatePurchasePaymentInput,
  corporationId: string,
  userId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(
    async (tx) => {
      const access = await getPurchaseAccess(tx, corporationId, userId);

      const purchase = await tx.purchase.findFirst({
        where: {
          id: purchaseId,
          corporationId,
          ...(!access.isHQAdmin && {
            branchId: access.branchId!,
          }),
        },
      });

      if (!purchase) {
        throw new Error("Purchase not found.");
      }

      if (purchase.status === "DRAFT" || purchase.status === "CANCELLED") {
        throw new Error(
          "Payments are allowed only for ordered or received purchases.",
        );
      }

      const paymentTotal = await tx.purchasePayment.aggregate({
        where: { purchaseId, corporationId },
        _sum: { amount: true },
      });

      const alreadyPaid = paymentTotal._sum.amount ?? new Prisma.Decimal(0);

      const outstanding = purchase.totalAmount.sub(alreadyPaid);
      const paymentAmount = new Prisma.Decimal(data.amount);

      if (paymentAmount.greaterThan(outstanding)) {
        throw new Error(
          `Payment exceeds the outstanding balance of ${outstanding.toFixed(2)}.`,
        );
      }

      const payment = await tx.purchasePayment.create({
        data: {
          purchaseId,
          corporationId: purchase.corporationId,
          amount: paymentAmount,
          method: data.method,
          ...(data.reference !== undefined && { reference: data.reference }),
          ...(data.notes !== undefined && { notes: data.notes }),
        },
      });

      await enqueueAuditOutbox(auditEvent, tx, payment.id, purchase.branchId);

      return payment;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};

// ==========================================
// CANCEL PURCHASE
// ==========================================

export const cancelPurchase = async (
  id: string,
  corporationId: string,
  userId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(
    async (tx) => {
      const access = await getPurchaseAccess(tx, corporationId, userId);

      const purchase = await tx.purchase.findFirst({
        where: {
          id,
          corporationId,
          ...(!access.isHQAdmin && {
            branchId: access.branchId!,
          }),
        },
        include: {
          items: true,
          payments: true,
        },
      });

      if (!purchase) {
        throw new Error("Purchase not found.");
      }

      if (purchase.status !== "DRAFT" && purchase.status !== "ORDERED") {
        throw new Error("Only draft or ordered purchases can be cancelled.");
      }

      const hasReceivedItems = purchase.items.some(
        (item) => item.receivedQuantity > 0,
      );

      if (hasReceivedItems) {
        throw new Error("Cannot cancel a purchase after receiving medicines.");
      }

      if (purchase.payments.length > 0) {
        throw new Error("Cannot cancel a purchase with recorded payments.");
      }

      const cancelledPurchase = await tx.purchase.update({
        where: {
          id_corporationId: {
            id,
            corporationId,
          },
          branchId: purchase.branchId,
          status: {
            in: ["DRAFT", "ORDERED"],
          },
        },
        data: {
          status: "CANCELLED",
        },
        include: {
          supplier: true,
          branch: true,
          items: true,
          payments: true,
        },
      });

      await enqueueAuditOutbox(
        auditEvent,
        tx,
        cancelledPurchase.id,
        cancelledPurchase.branchId,
      );

      return cancelledPurchase;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};
