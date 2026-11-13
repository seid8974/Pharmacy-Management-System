import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "../config/prisma";
import type {
  CreatePurchaseInput,
  CreatePurchasePaymentInput,
  ReceivePurchaseInput,
  UpdatePurchaseInput,
} from "../schemas/purchase.schema";

// Create a new purchase
export const createPurchase = async (
  data: CreatePurchaseInput,
  corporationId: string,
  userId: string,
) => {
  // 1. Check the user's assigned roles
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: true },
  });

  const isHQAdmin = userRoles.some((item) => item.role.name === "HQ_ADMIN");

  // 2. Check branch access
  if (!isHQAdmin) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user?.branchId || user.branchId !== data.branchId) {
      throw new Error("You are not allowed to access this branch.");
    }
  }

  // 3. Check whether the branch belongs to this corporation
  const branch = await prisma.branch.findFirst({
    where: {
      id: data.branchId,
      corporationId,
      isActive: true,
    },
  });

  if (!branch) {
    throw new Error("Branch not found or inactive.");
  }

  // 4. Check whether the supplier belongs to this corporation
  const supplier = await prisma.supplier.findFirst({
    where: {
      id: data.supplierId,
      corporationId,
      isActive: true,
    },
  });

  if (!supplier) {
    throw new Error("Supplier not found or inactive.");
  }

  // 5. Check whether all medicines belong to this corporation
  const medicineIds = data.items.map((item) => item.medicineId);

  const medicines = await prisma.medicine.findMany({
    where: {
      id: { in: medicineIds },
      corporationId,
      isActive: true,
    },
  });

  if (medicines.length !== new Set(medicineIds).size) {
    throw new Error("One or more medicines are invalid or inactive.");
  }

  // 6. Calculate purchase subtotal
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

  // 7. Generate purchase number
  const purchaseNumber = `PUR-${Date.now()}-${randomUUID().slice(0, 8)}`;

  // 8. Save purchase and its items
  const purchase = await prisma.purchase.create({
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

  return purchase;
};

// Get all purchases
export const getAllPurchases = async (
  corporationId: string,
  userId: string,
) => {
  // Check user's role
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: true },
  });

  const isHQAdmin = userRoles.some((item) => item.role.name === "HQ_ADMIN");

  // Check assigned branch for non-HQ admins
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { branchId: true },
  });

  if (!isHQAdmin && !user?.branchId) {
    throw new Error("You are not assigned to a branch.");
  }

  // Retrieve purchases
  const purchases = await prisma.purchase.findMany({
    where: {
      corporationId,
      ...(isHQAdmin ? {} : { branchId: user!.branchId! }),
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

// Get a single purchase by ID
export const getPurchaseById = async (
  id: string,
  corporationId: string,
  userId: string,
) => {
  // Check user's role
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: true },
  });

  const isHQAdmin = userRoles.some((item) => item.role.name === "HQ_ADMIN");

  // Check assigned branch for non-HQ admins
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { branchId: true },
  });

  if (!isHQAdmin && !user?.branchId) {
    throw new Error("You are not assigned to a branch.");
  }

  // Find purchase within the corporation and authorized branch
  const purchase = await prisma.purchase.findFirst({
    where: {
      id,
      corporationId,
      ...(isHQAdmin ? {} : { branchId: user!.branchId! }),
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

// Update a purchase
export const updatePurchase = async (
  id: string,
  data: UpdatePurchaseInput,
  corporationId: string,
  userId: string,
) => {
  // 1. Check user's role
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: true },
  });

  const isHQAdmin = userRoles.some((item) => item.role.name === "HQ_ADMIN");

  // 2. Check assigned branch for non-HQ admins
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { branchId: true },
  });

  if (!isHQAdmin && !user?.branchId) {
    throw new Error("You are not assigned to a branch.");
  }

  // 3. Find the purchase within the authorized scope
  const purchase = await prisma.purchase.findFirst({
    where: {
      id,
      corporationId,
      ...(isHQAdmin ? {} : { branchId: user!.branchId! }),
    },
  });

  if (!purchase) {
    throw new Error("Purchase not found.");
  }

  // 4. Only DRAFT purchases can be updated
  if (purchase.status !== "DRAFT") {
    throw new Error("Only draft purchases can be updated.");
  }

  // 5. Calculate updated totals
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

  // 6. Update the purchase
  const updatedPurchase = await prisma.purchase.update({
    where: { id },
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

  return updatedPurchase;
};

// Mark a purchase as ordered
export const orderPurchase = async (
  id: string,
  corporationId: string,
  userId: string,
) => {
  // 1. Check user's role
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: true },
  });

  const isHQAdmin = userRoles.some((item) => item.role.name === "HQ_ADMIN");

  // 2. Check assigned branch for non-HQ admins
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { branchId: true },
  });

  if (!isHQAdmin && !user?.branchId) {
    throw new Error("You are not assigned to a branch.");
  }

  // 3. Find the purchase
  const purchase = await prisma.purchase.findFirst({
    where: {
      id,
      corporationId,
      ...(isHQAdmin ? {} : { branchId: user!.branchId! }),
    },
  });

  if (!purchase) {
    throw new Error("Purchase not found.");
  }

  // 4. Only DRAFT purchases can be ordered
  if (purchase.status !== "DRAFT") {
    throw new Error("Only draft purchases can be ordered.");
  }

  // 5. Update purchase status
  const updatedPurchase = await prisma.purchase.update({
    where: { id },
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

  return updatedPurchase;
};

// Receive medicines from a supplier
export const receivePurchase = async (
  id: string,
  data: ReceivePurchaseInput,
  corporationId: string,
  userId: string,
) => {
  return prisma.$transaction(async (tx) => {
    // 1. Check user's role
    const userRoles = await tx.userRole.findMany({
      where: { userId },
      include: { role: true },
    });

    const isHQAdmin = userRoles.some((item) => item.role.name === "HQ_ADMIN");

    // 2. Check assigned branch
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { branchId: true },
    });

    if (!isHQAdmin && !user?.branchId) {
      throw new Error("You are not assigned to a branch.");
    }

    // 3. Find the purchase
    const purchase = await tx.purchase.findFirst({
      where: {
        id,
        corporationId,
        ...(isHQAdmin ? {} : { branchId: user!.branchId! }),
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

    // 4. Prevent duplicate purchase item IDs in one request
    const itemIds = data.items.map((item) => item.purchaseItemId);

    if (new Set(itemIds).size !== itemIds.length) {
      throw new Error("Duplicate purchase items are not allowed.");
    }

    // 5. Process each received item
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

      // Do not receive expired medicines
      if (purchaseItem.expiryDate <= new Date()) {
        throw new Error(`Batch ${purchaseItem.batchNumber} has expired.`);
      }

      // 6. Find an existing batch
      const existingBatch = await tx.inventoryBatch.findUnique({
        where: {
          branchId_medicineId_batchNumber: {
            branchId: purchase.branchId,
            medicineId: purchaseItem.medicineId,
            batchNumber: purchaseItem.batchNumber,
          },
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

      // 7. Create or increase the inventory batch
      await tx.inventoryBatch.upsert({
        where: {
          branchId_medicineId_batchNumber: {
            branchId: purchase.branchId,
            medicineId: purchaseItem.medicineId,
            batchNumber: purchaseItem.batchNumber,
          },
        },
        create: {
          branchId: purchase.branchId,
          medicineId: purchaseItem.medicineId,
          batchNumber: purchaseItem.batchNumber,
          quantity: receivedItem.quantityToReceive,
          purchasePrice: purchaseItem.unitCost,
          expiryDate: purchaseItem.expiryDate,
          sellingPrice: purchaseItem.sellingPrice,
        },
        update: {
          quantity: {
            increment: receivedItem.quantityToReceive,
          },
          ...(purchaseItem.sellingPrice != null && {
            sellingPrice: purchaseItem.sellingPrice,
          }),
        },
      });

      // 8. Update branch inventory summary
      await tx.inventory.upsert({
        where: {
          branchId_medicineId: {
            branchId: purchase.branchId,
            medicineId: purchaseItem.medicineId,
          },
        },
        create: {
          branchId: purchase.branchId,
          medicineId: purchaseItem.medicineId,
          stockQuantity: receivedItem.quantityToReceive,
        },
        update: {
          stockQuantity: {
            increment: receivedItem.quantityToReceive,
          },
        },
      });

      // 9. Record stock movement
      await tx.stockMovement.create({
        data: {
          type: "PURCHASE",
          quantity: receivedItem.quantityToReceive,
          reference: purchase.purchaseNumber,
          notes: `Received from supplier: ${purchase.supplierId}`,
          branchId: purchase.branchId,
          medicineId: purchaseItem.medicineId,
          batchId:
            existingBatch?.id ??
            (
              await tx.inventoryBatch.findUniqueOrThrow({
                where: {
                  branchId_medicineId_batchNumber: {
                    branchId: purchase.branchId,
                    medicineId: purchaseItem.medicineId,
                    batchNumber: purchaseItem.batchNumber,
                  },
                },
                select: { id: true },
              })
            ).id,
        },
      });

      // 10. Update received quantity
      await tx.purchaseItem.update({
        where: { id: purchaseItem.id },
        data: {
          receivedQuantity: {
            increment: receivedItem.quantityToReceive,
          },
        },
      });
    }

    // 11. Get the latest purchase item quantities
    const updatedItems = await tx.purchaseItem.findMany({
      where: { purchaseId: id },
    });

    const allReceived = updatedItems.every(
      (item) => item.receivedQuantity === item.quantity,
    );

    const anyReceived = updatedItems.some((item) => item.receivedQuantity > 0);

    // 12. Automatically update purchase status
    const updatedPurchase = await tx.purchase.update({
      where: { id },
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

    return updatedPurchase;
  });
};

// Record a supplier payment
export const createPurchasePayment = async (
  purchaseId: string,
  data: CreatePurchasePaymentInput,
  corporationId: string,
  userId: string,
) => {
  // 1. Check user's role
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: true },
  });

  const isHQAdmin = userRoles.some((item) => item.role.name === "HQ_ADMIN");

  // 2. Check assigned branch
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { branchId: true },
  });

  if (!isHQAdmin && !user?.branchId) {
    throw new Error("You are not assigned to a branch.");
  }

  // 3. Find purchase
  return prisma.$transaction(async (tx) => {
    const purchase = await tx.purchase.findFirst({
      where: {
        id: purchaseId,
        corporationId,
        ...(isHQAdmin ? {} : { branchId: user!.branchId! }),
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

    // 4. Calculate existing payments
    const paymentTotal = await tx.purchasePayment.aggregate({
      where: { purchaseId },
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

    // 5. Save payment
    const payment = await tx.purchasePayment.create({
      data: {
        purchaseId,
        amount: paymentAmount,
        method: data.method,
        ...(data.reference !== undefined && {
          reference: data.reference,
        }),
        ...(data.notes !== undefined && {
          notes: data.notes,
        }),
      },
    });

    return payment;
  });
};

// Cancel a purchase
export const cancelPurchase = async (
  id: string,
  corporationId: string,
  userId: string,
) => {
  // 1. Check user's role
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: true },
  });

  const isHQAdmin = userRoles.some((item) => item.role.name === "HQ_ADMIN");

  // 2. Check assigned branch
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { branchId: true },
  });

  if (!isHQAdmin && !user?.branchId) {
    throw new Error("You are not assigned to a branch.");
  }

  // 3. Find purchase
  const purchase = await prisma.purchase.findFirst({
    where: {
      id,
      corporationId,
      ...(isHQAdmin ? {} : { branchId: user!.branchId! }),
    },
    include: {
      items: true,
      payments: true,
    },
  });

  if (!purchase) {
    throw new Error("Purchase not found.");
  }

  // 4. Check whether it can be cancelled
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

  // 5. Update status
  const cancelledPurchase = await prisma.purchase.update({
    where: { id },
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

  return cancelledPurchase;
};
