import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";
import prisma from "../config/prisma";
import type {
  CreateSaleReturnInput,
  CompleteSaleReturnInput,
  RejectSaleReturnInput,
} from "../schemas/sale-return.schema";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

type Tx = Prisma.TransactionClient;

const decimal = (value: number | string) => new Prisma.Decimal(String(value));

const makeNumber = (prefix: string) =>
  `${prefix}-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;

const getReturnApprovalScope = async (
  userId: string,
  corporationId: string,
  requestedBranchId?: string,
) => {
  const member = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId: corporationId,
        userId,
      },
    },
    include: {
      memberRoles: {
        where: {
          roleDefinition: { organizationId: corporationId },
        },
        select: {
          roleDefinition: { select: { name: true } },
        },
      },
    },
  });

  if (!member) {
    throw new Error("You are not a member of this organization.");
  }

  const roles = new Set([
    member.role,
    ...member.memberRoles.map((item) => item.roleDefinition.name),
  ]);
  const isHQAdmin = roles.has("HQ_ADMIN");

  if (!isHQAdmin && !roles.has("BRANCH_MANAGER")) {
    throw new Error(
      "Only HQ administrators and branch managers can approve returns.",
    );
  }

  const branchId = isHQAdmin ? requestedBranchId : member.branchId;

  if (!branchId && !isHQAdmin) {
    throw new Error("You are not assigned to a branch.");
  }

  if (requestedBranchId && branchId !== requestedBranchId) {
    throw new Error("You cannot approve returns for another branch.");
  }

  if (branchId) {
    const branch = await prisma.branch.findFirst({
      where: {
        id: branchId,
        corporationId,
        isActive: true,
      },
      select: { id: true },
    });

    if (!branch) {
      throw new Error("Branch not found or inactive.");
    }
  }

  return { branchId };
};

const validateCashSession = async (
  tx: Tx,
  cashSessionId: string | undefined,
  branchId: string,
  corporationId: string,
  method: string,
) => {
  if (method !== "CASH") {
    if (cashSessionId) {
      throw new Error("Cash sessions can only be used for cash refunds.");
    }

    return null;
  }

  if (!cashSessionId) {
    throw new Error("An open cash session is required for cash refunds.");
  }

  const session = await tx.cashSession.findFirst({
    where: {
      id: cashSessionId,
      status: "OPEN",
      register: {
        branchId,
        branch: { corporationId },
        isActive: true,
      },
    },
  });

  if (!session) {
    throw new Error(
      "Cash session not found, closed, or not associated with this branch.",
    );
  }

  return session;
};

// Create a return request.
export const createSaleReturn = async (
  data: CreateSaleReturnInput,
  saleId: string,
  corporationId: string,
  branchId: string | undefined,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(
    async (tx) => {
      const sale = await tx.sale.findFirst({
        where: {
          id: saleId,
          corporationId,
          ...(branchId ? { branchId } : {}),
          status: {
            in: ["COMPLETED", "PARTIALLY_REFUNDED"],
          },
        },
        include: {
          items: true,
        },
      });

      if (!sale) {
        throw new Error("Completed sale not found.");
      }

      const saleItemIds = data.items.map((item) => item.saleItemId);

      if (new Set(saleItemIds).size !== saleItemIds.length) {
        throw new Error(
          "Each sale item can only appear once in a return request.",
        );
      }

      // Find all existing return requests that have not been rejected.
      // These requests reserve quantities to prevent overlapping returns.
      const existingReturns = await tx.saleReturn.findMany({
        where: {
          saleId,
          branchId: sale.branchId,
          corporationId: sale.corporationId,
          status: {
            not: "REJECTED",
          },
        },
        include: {
          items: true,
        },
      });

      const existingQuantities = new Map<string, number>();

      for (const existingReturn of existingReturns) {
        for (const item of existingReturn.items) {
          const previous = existingQuantities.get(item.saleItemId) ?? 0;

          existingQuantities.set(item.saleItemId, previous + item.quantity);
        }
      }

      const returnItems = [];

      for (const item of data.items) {
        const saleItem = sale.items.find(
          (saleItem) => saleItem.id === item.saleItemId,
        );

        if (!saleItem) {
          throw new Error(
            `Sale item ${item.saleItemId} does not belong to this sale.`,
          );
        }

        const alreadyReserved = existingQuantities.get(item.saleItemId) ?? 0;

        const availableQuantity = saleItem.quantity - alreadyReserved;

        if (item.quantity > availableQuantity) {
          throw new Error(
            `Cannot return ${item.quantity} units. Only ${availableQuantity} units remain eligible for return.`,
          );
        }

        // returnItems.push({
        //   branchId: sale.branchId,
        //   corporationId: sale.corporationId,
        //   medicineId: saleItem.medicineId,

        //   quantity: item.quantity,
        //   unitPrice: saleItem.unitPrice,
        //   totalAmount: decimal(0),
        //   restock: item.restock,
        //   notes: item.notes ?? null,

        //   saleItem: {
        //     connect: {
        //       id_branchId_corporationId: {
        //         id: saleItem.id,
        //         branchId: sale.branchId,
        //         corporationId: sale.corporationId,
        //       },
        //     },
        //   },

        //   batch: {
        //     connect: {
        //       id_branchId_medicineId_corporationId: {
        //         id: saleItem.batchId,
        //         branchId: sale.branchId,
        //         medicineId: saleItem.medicineId,
        //         corporationId: sale.corporationId,
        //       },
        //     },
        //   },
        // });

        returnItems.push({
          quantity: item.quantity,
          unitPrice: saleItem.unitPrice,
          totalAmount: decimal(0),
          restock: item.restock,
          notes: item.notes ?? null,

          saleItem: {
            connect: {
              id_branchId_corporationId: {
                id: saleItem.id,
                branchId: sale.branchId,
                corporationId,
              },
            },
          },

          batch: {
            connect: {
              id_branchId_medicineId_corporationId: {
                id: saleItem.batchId,
                branchId: sale.branchId,
                medicineId: saleItem.medicineId,
                corporationId,
              },
            },
          },
        });
      }

      const saleReturn = await tx.saleReturn.create({
        data: {
          returnNumber: makeNumber("RET"),
          reason: data.reason,
          notes: data.notes ?? null,
          saleId,
          branchId: sale.branchId,
          corporationId: sale.corporationId,
          items: {
            create: returnItems,
          },
        },
        include: {
          items: true,
        },
      });

      await enqueueAuditOutbox(
        auditEvent,
        tx,
        saleReturn.id,
        sale.branchId,
      );

      return saleReturn;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};

// List returns within the current organization and branch scope.
export const getSaleReturns = async (
  corporationId: string,
  branchId?: string,
) => {
  return prisma.saleReturn.findMany({
    where: {
      sale: {
        corporationId,
        ...(branchId ? { branchId } : {}),
      },
    },
    include: {
      sale: {
        select: {
          id: true,
          saleNumber: true,
          branchId: true,
          totalAmount: true,
          status: true,
        },
      },
      items: {
        include: {
          saleItem: {
            include: {
              medicine: true,
            },
          },
        },
      },
      refund: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
};

// Get one return.
export const getSaleReturnById = async (
  returnId: string,
  corporationId: string,
  branchId?: string,
) => {
  const saleReturn = await prisma.saleReturn.findFirst({
    where: {
      id: returnId,
      sale: {
        corporationId,
        ...(branchId ? { branchId } : {}),
      },
    },
    include: {
      sale: {
        include: {
          items: {
            include: {
              medicine: true,
              batch: true,
            },
          },
          payments: true,
        },
      },
      items: {
        include: {
          saleItem: {
            include: {
              medicine: true,
            },
          },
          batch: true,
        },
      },
      refund: true,
    },
  });

  if (!saleReturn) {
    throw new Error("Sale return not found.");
  }

  return saleReturn;
};

// Approve a requested return.
export const approveSaleReturn = async (
  returnId: string,
  corporationId: string,
  userId: string,
  branchId: string | undefined,
  auditEvent: AuditOutboxEvent,
) => {
  const access = await getReturnApprovalScope(
    userId,
    corporationId,
    branchId,
  );

  return prisma.$transaction(async (tx) => {
    const saleReturn = await tx.saleReturn.findFirst({
      where: {
        id: returnId,
        status: "REQUESTED",
        corporationId,
        ...(access.branchId ? { branchId: access.branchId } : {}),
        sale: {
          corporationId,
          ...(access.branchId ? { branchId: access.branchId } : {}),
        },
      },
    });

    if (!saleReturn) {
      throw new Error(
        "Requested return not found or has already been processed.",
      );
    }

    const approvedReturn = await tx.saleReturn.update({
      where: {
        id_branchId_corporationId: {
          id: saleReturn.id,
          branchId: saleReturn.branchId,
          corporationId,
        },
        status: "REQUESTED",
      },
      data: {
        status: "APPROVED",
      },
      include: {
        items: true,
        sale: true,
      },
    });

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      approvedReturn.id,
      approvedReturn.branchId,
    );

    return approvedReturn;
  });
};

// Reject a requested return.
export const rejectSaleReturn = async (
  returnId: string,
  corporationId: string,
  data: RejectSaleReturnInput,
  userId: string,
  branchId: string | undefined,
  auditEvent: AuditOutboxEvent,
) => {
  const access = await getReturnApprovalScope(
    userId,
    corporationId,
    branchId,
  );

  return prisma.$transaction(async (tx) => {
    const saleReturn = await tx.saleReturn.findFirst({
      where: {
        id: returnId,
        status: "REQUESTED",
        corporationId,
        ...(access.branchId ? { branchId: access.branchId } : {}),
        sale: {
          corporationId,
          ...(access.branchId ? { branchId: access.branchId } : {}),
        },
      },
    });

    if (!saleReturn) {
      throw new Error(
        "Requested return not found or has already been processed.",
      );
    }

    const rejectedReturn = await tx.saleReturn.update({
      where: {
        id_branchId_corporationId: {
          id: saleReturn.id,
          branchId: saleReturn.branchId,
          corporationId,
        },
        status: "REQUESTED",
      },
      data: {
        status: "REJECTED",
        notes: data.notes
          ? `${saleReturn.notes ?? ""}\nRejection: ${data.notes}`.trim()
          : saleReturn.notes,
      },
      include: {
        items: true,
        sale: true,
      },
    });

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      rejectedReturn.id,
      rejectedReturn.branchId,
    );

    return rejectedReturn;
  });
};

// Complete an approved return and process its refund.
export const completeSaleReturn = async (
  returnId: string,
  corporationId: string,
  data: CompleteSaleReturnInput,
  userId: string,
  branchId: string | undefined,
  auditEvent: AuditOutboxEvent,
) => {
  const access = await getReturnApprovalScope(
    userId,
    corporationId,
    branchId,
  );

  return prisma.$transaction(
    async (tx) => {
      const saleReturn = await tx.saleReturn.findFirst({
        where: {
          id: returnId,
          status: "APPROVED",
          corporationId,
          ...(access.branchId ? { branchId: access.branchId } : {}),
          sale: {
            corporationId,
            ...(access.branchId ? { branchId: access.branchId } : {}),
          },
        },
        include: {
          sale: {
            include: {
              items: true,
              payments: true,
            },
          },
          items: {
            include: {
              saleItem: true,
              batch: true,
            },
          },
        },
      });

      if (!saleReturn) {
        throw new Error("Approved return not found or already completed.");
      }

      const sale = saleReturn.sale;

      // Load previously completed returns.
      const previousReturns = await tx.saleReturn.findMany({
        where: {
          saleId: sale.id,
          branchId: sale.branchId,
          corporationId,
          status: "COMPLETED",
        },
        include: {
          items: true,
          refund: true,
        },
      });

      let returnValue = decimal(0);
      const completedItemUpdates: {
        id: string;
        totalAmount: Prisma.Decimal;
      }[] = [];

      // Calculate the returned value using the original sale snapshots.
      for (const returnItem of saleReturn.items) {
        const saleItem = returnItem.saleItem;

        const previousItems = previousReturns
          .flatMap((previousReturn) => previousReturn.items)
          .filter((previousItem) => previousItem.saleItemId === saleItem.id);

        const previousQuantity = previousItems.reduce(
          (sum, item) => sum + item.quantity,
          0,
        );

        const previousValue = previousItems.reduce(
          (sum, item) => sum.add(item.totalAmount),
          decimal(0),
        );

        const remainingQuantity = saleItem.quantity - previousQuantity;

        if (returnItem.quantity > remainingQuantity) {
          throw new Error(
            `Return quantity exceeds the remaining eligible quantity for sale item ${saleItem.id}.`,
          );
        }

        // Original item value includes its item discount and tax.
        const originalValue = saleItem.totalPrice
          .sub(saleItem.saleDiscount)
          .add(saleItem.taxAmount);

        const remainingValue = originalValue.sub(previousValue);

        if (remainingValue.lt(0)) {
          throw new Error(
            "Invalid return calculation: previous returns exceed the original item value.",
          );
        }

        // The last return receives the remaining cents to avoid rounding loss.
        const itemReturnValue =
          returnItem.quantity === remainingQuantity
            ? remainingValue
            : remainingValue
                .mul(returnItem.quantity)
                .div(remainingQuantity)
                .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

        returnValue = returnValue.add(itemReturnValue);

        completedItemUpdates.push({
          id: returnItem.id,
          totalAmount: itemReturnValue,
        });
      }

      // Calculate the total amount originally paid.
      const totalPaid = sale.payments.reduce(
        (sum, payment) => sum.add(payment.amount),
        decimal(0),
      );

      // Calculate refunds already completed.
      const previousRefunds = previousReturns.reduce(
        (sum, previousReturn) =>
          sum.add(previousReturn.refund?.amount ?? decimal(0)),
        decimal(0),
      );

      const availableRefund = totalPaid.sub(previousRefunds);

      // Never refund more than the customer actually paid.
      // Unpaid returned goods can be returned without a monetary refund.
      const refundAmount = Prisma.Decimal.min(
        returnValue,
        Prisma.Decimal.max(availableRefund, decimal(0)),
      );

      let refund = null;

      if (refundAmount.gt(0)) {
        if (!data.method) {
          throw new Error(
            "A refund payment method is required when a refund is due.",
          );
        }

        const cashSession = await validateCashSession(
          tx,
          data.cashSessionId,
          sale.branchId,
          corporationId,
          data.method,
        );

        refund = await tx.refund.create({
          data: {
            refundNumber: makeNumber("REF"),
            amount: refundAmount,
            status: "COMPLETED",
            method: data.method,
            reference: data.reference ?? null,
            notes: data.notes ?? null,
            refundedAt: new Date(),

            returnId,
            branchId: saleReturn.branchId,
            corporationId: saleReturn.corporationId,
          },
        });

        // Record cash leaving the register.
        if (cashSession) {
          await tx.cashMovement.create({
            data: {
              type: "REFUND",
              amount: refundAmount,
              description: `Refund for ${saleReturn.returnNumber}`,
              reference: refund.refundNumber,
              sessionId: cashSession.id,
            },
          });
        }
      } else if (data.cashSessionId) {
        throw new Error(
          "A cash session cannot be supplied when no monetary refund is due.",
        );
      }

      // Restock original batches only when explicitly requested.
      for (const returnItem of saleReturn.items) {
        if (!returnItem.restock) continue;

        if (returnItem.batch.expiryDate <= new Date()) {
          throw new Error(
            `Cannot restock expired batch ${returnItem.batch.batchNumber}.`,
          );
        }

        await tx.inventoryBatch.update({
          where: {
            id_branchId_medicineId_corporationId: {
              id: returnItem.batchId,
              branchId: sale.branchId,
              medicineId: returnItem.saleItem.medicineId,
              corporationId,
            },
          },
          data: {
            quantity: {
              increment: returnItem.quantity,
            },
          },
        });

        const inventoryUpdate = await tx.inventory.updateMany({
          where: {
            branchId: sale.branchId,
            medicineId: returnItem.saleItem.medicineId,
            corporationId,
          },
          data: {
            stockQuantity: {
              increment: returnItem.quantity,
            },
          },
        });

        if (inventoryUpdate.count !== 1) {
          throw new Error("Inventory record not found for the returned item.");
        }

        await tx.stockMovement.create({
          data: {
            type: "RETURN",
            quantity: returnItem.quantity,
            reference: saleReturn.returnNumber,
            notes: `Restocked from sales return ${saleReturn.returnNumber}`,
            corporationId,
            branchId: sale.branchId,
            medicineId: returnItem.saleItem.medicineId,
            batchId: returnItem.batchId,
          },
        });
      }

      // Persist the calculated value for each returned item.
      for (const item of completedItemUpdates) {
        await tx.saleReturnItem.update({
          where: {
            id: item.id,
            branchId: sale.branchId,
            corporationId,
          },
          data: {
            totalAmount: item.totalAmount,
          },
        });
      }

      // Complete the return.
      const completedReturn = await tx.saleReturn.update({
        where: {
          id_branchId_corporationId: {
            id: saleReturn.id,
            branchId: saleReturn.branchId,
            corporationId,
          },
          status: "APPROVED",
        },
        data: {
          status: "COMPLETED",
          totalRefund: refundAmount,
          notes: data.notes
            ? `${saleReturn.notes ?? ""}\nCompletion: ${data.notes}`.trim()
            : saleReturn.notes,
        },
        include: {
          items: true,
          refund: true,
          sale: true,
        },
      });

      // Update overall sale and payment statuses.
      const allCompletedReturns = [
        ...previousReturns,
        {
          ...saleReturn,
          items: saleReturn.items.map((item) => ({
            ...item,
            totalAmount:
              completedItemUpdates.find((update) => update.id === item.id)
                ?.totalAmount ?? item.totalAmount,
          })),
          refund,
        },
      ];

      const totalReturnedValue = allCompletedReturns.reduce(
        (sum, completed) =>
          sum.add(
            completed.items.reduce(
              (itemSum, item) => itemSum.add(item.totalAmount),
              decimal(0),
            ),
          ),
        decimal(0),
      );

      const totalRefunded = allCompletedReturns.reduce(
        (sum, completed) => sum.add(completed.refund?.amount ?? decimal(0)),
        decimal(0),
      );

      const netSaleValue = Prisma.Decimal.max(
        sale.totalAmount.sub(totalReturnedValue),
        decimal(0),
      );

      const netPaid = Prisma.Decimal.max(
        totalPaid.sub(totalRefunded),
        decimal(0),
      );

      const saleStatus = totalReturnedValue.gte(sale.totalAmount)
        ? "REFUNDED"
        : "PARTIALLY_REFUNDED";

      let paymentStatus: "UNPAID" | "PARTIALLY_PAID" | "PAID" | "REFUNDED";

      if (totalPaid.gt(0) && totalRefunded.gte(totalPaid)) {
        paymentStatus = "REFUNDED";
      } else if (netPaid.gte(netSaleValue)) {
        paymentStatus = "PAID";
      } else if (netPaid.gt(0)) {
        paymentStatus = "PARTIALLY_PAID";
      } else {
        paymentStatus = "UNPAID";
      }

      await tx.sale.update({
        where: {
          id_branchId_corporationId: {
            id: sale.id,
            branchId: sale.branchId,
            corporationId,
          },
        },
        data: {
          status: saleStatus,
          paymentStatus,
        },
      });

      await enqueueAuditOutbox(
        auditEvent,
        tx,
        completedReturn.id,
        completedReturn.branchId,
      );

      return completedReturn;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};
