import { Prisma } from "@prisma/client";
import prisma from "../config/prisma";
import type { CreatePaymentInput } from "../schemas/payment.schema";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

const validateCashSession = async (
  tx: Prisma.TransactionClient,
  cashSessionId: string | undefined,
  branchId: string,
  corporationId: string,
  method: string,
) => {
  if (method !== "CASH") {
    if (cashSessionId) {
      throw new Error("Cash sessions can only be used for cash payments.");
    }

    return null;
  }

  if (!cashSessionId) {
    throw new Error("An open cash session is required.");
  }

  const session = await tx.cashSession.findFirst({
    where: {
      id: cashSessionId,
      status: "OPEN",
      register: {
        branchId,
        branch: {
          corporationId,
        },
        isActive: true,
      },
    },
  });

  if (!session) {
    throw new Error("Invalid or closed cash session.");
  }

  return session;
};

export const addPayment = async (
  saleId: string,
  corporationId: string,
  data: CreatePaymentInput,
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
          status: "COMPLETED",
        },
        include: {
          payments: true,
        },
      });

      if (!sale) throw new Error("Sale not found.");

      const paid = sale.payments.reduce(
        (sum, payment) => sum.add(payment.amount.toString()),
        new Prisma.Decimal(0),
      );

      const amount = new Prisma.Decimal(String(data.amount));

      const remaining = sale.totalAmount.sub(paid);

      if (amount.gt(remaining)) {
        throw new Error(
          `Payment exceeds the outstanding balance of ${remaining.toFixed(2)}.`,
        );
      }

      const cashSession = await validateCashSession(
        tx,
        data.cashSessionId,
        sale.branchId,
        corporationId,
        data.method,
      );

      const payment = await tx.salePayment.create({
        data: {
          saleId,
          corporationId,
          branchId: sale.branchId,
          amount: new Prisma.Decimal(data.amount),
          method: data.method,
          reference: data.reference ?? null,
          notes: data.notes ?? null,
          cashSessionId: cashSession?.id ?? null,
        },
      });

      if (cashSession) {
        await tx.cashMovement.create({
          data: {
            type: "SALE",
            amount,
            description: "Additional sale payment",
            reference: sale.saleNumber,
            sessionId: cashSession.id,
          },
        });
      }

      const newPaid = paid.add(amount);

      const paymentStatus = newPaid.gte(sale.totalAmount)
        ? "PAID"
        : "PARTIALLY_PAID";

      const saleUpdate = await tx.sale.updateMany({
        where: {
          id: saleId,
          corporationId,
          branchId: sale.branchId,
        },
        data: { paymentStatus },
      });

      if (saleUpdate.count !== 1) {
        throw new Error("Sale not found.");
      }

      if (paymentStatus === "PAID") {
        const invoiceUpdate = await tx.invoice.updateMany({
          where: {
            saleId,
            sale: {
              corporationId,
              branchId: sale.branchId,
            },
          },
          data: { status: "PAID" },
        });

        if (invoiceUpdate.count !== 1) {
          throw new Error("Invoice not found for this sale.");
        }
      }

      await enqueueAuditOutbox(auditEvent, tx, payment.id, sale.branchId);

      return payment;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};

export const getSalePayments = async (
  saleId: string,
  corporationId: string,
  branchId?: string,
) => {
  const sale = await prisma.sale.findFirst({
    where: {
      id: saleId,
      corporationId,
      ...(branchId ? { branchId } : {}),
    },
  });

  if (!sale) throw new Error("Sale not found.");

  return prisma.salePayment.findMany({
    where: {
      saleId,
      corporationId,
      branchId: sale.branchId,
    },
    orderBy: { paidAt: "desc" },
    include: {
      cashSession: {
        include: {
          register: true,
        },
      },
    },
  });
};
