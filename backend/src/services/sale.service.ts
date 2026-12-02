import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";
import prisma from "../config/prisma";
import type { CreateSaleInput } from "../schemas/sale.schema";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

type Tx = Prisma.TransactionClient;

const decimal = (value: number | string) => new Prisma.Decimal(String(value));

const allocateProportionally = (
  amount: Prisma.Decimal,
  weights: Prisma.Decimal[],
): Prisma.Decimal[] => {
  const totalWeight = weights.reduce(
    (sum, weight) => sum.add(weight),
    decimal(0),
  );

  if (amount.isZero()) {
    return weights.map(() => decimal(0));
  }

  if (!totalWeight.gt(0)) {
    throw new Error("Cannot allocate an amount across zero-value items.");
  }

  let allocated = decimal(0);

  return weights.map((weight, index) => {
    // Give the final allocation the remaining amount.
    // This prevents rounding differences.
    if (index === weights.length - 1) {
      return amount.sub(allocated).toDecimalPlaces(2);
    }

    const share = amount
      .mul(weight)
      .div(totalWeight)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN);

    allocated = allocated.add(share);

    return share;
  });
};

const makeNumber = (prefix: string) =>
  `${prefix}-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;

const getPaymentStatus = (paid: Prisma.Decimal, total: Prisma.Decimal) => {
  if (paid.gte(total)) return "PAID" as const;
  if (paid.gt(0)) return "PARTIALLY_PAID" as const;
  return "UNPAID" as const;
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
      throw new Error("Cash sessions can only be used for cash payments.");
    }
    return null;
  }

  if (!cashSessionId) {
    throw new Error("An open cash session is required for cash payments.");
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

export const createSale = async (
  data: CreateSaleInput,
  corporationId: string,
  branchId: string,
  userId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(
    async (tx) => {
      // 1. Validate branch
      const branch = await tx.branch.findFirst({
        where: {
          id: branchId,
          corporationId,
          isActive: true,
        },
      });

      if (!branch) {
        throw new Error("Invalid or inactive branch.");
      }

      // 2. Validate optional customer
      if (data.customerId) {
        const customer = await tx.customer.findFirst({
          where: {
            id: data.customerId,
            corporationId,
            isActive: true,
          },
        });

        if (!customer) {
          throw new Error("Customer not found or inactive.");
        }
      }

      // 3. Prevent duplicate medicine lines
      const medicineIds = data.items.map((item) => item.medicineId);

      if (new Set(medicineIds).size !== medicineIds.length) {
        throw new Error("Each medicine must appear only once in the sale.");
      }

      // 4. Load medicines and validate stock
      const preparedItems: {
        medicineId: string;
        quantity: number;
        itemDiscount: Prisma.Decimal;
        lineNet: Prisma.Decimal;
        taxRate: Prisma.Decimal;
        batches: {
          id: string;
          quantity: number;
          unitPrice: Prisma.Decimal;
          gross: Prisma.Decimal;
          discount: Prisma.Decimal;
          totalPrice: Prisma.Decimal;
          saleDiscount: Prisma.Decimal;
          taxAmount: Prisma.Decimal;
        }[];
      }[] = [];

      let subtotal = decimal(0);
      let itemDiscountTotal = decimal(0);
      let netBeforeSaleDiscount = decimal(0);

      for (const item of data.items) {
        const medicine = await tx.medicine.findFirst({
          where: {
            id: item.medicineId,
            corporationId,
            isActive: true,
          },
          include: {
            taxRate: true,
          },
        });

        if (!medicine) {
          throw new Error(`Medicine ${item.medicineId} not found or inactive.`);
        }

        if (medicine.prescriptionRequired) {
          throw new Error(
            `${medicine.genericName} requires prescription verification. Prescription-enabled sales are not yet integrated.`,
          );
        }

        const inventory = await tx.inventory.findFirst({
          where: {
            branchId,
            medicineId: medicine.id,
            corporationId,
          },
        });

        if (!inventory || inventory.stockQuantity < item.quantity) {
          throw new Error(
            `Insufficient inventory for ${medicine.genericName}.`,
          );
        }

        // FEFO: earliest expiry first.
        const batches = await tx.inventoryBatch.findMany({
          where: {
            corporationId,
            branchId,
            medicineId: medicine.id,
            quantity: { gt: 0 },
            expiryDate: { gt: new Date() },
          },
          orderBy: [{ expiryDate: "asc" }, { createdAt: "asc" }],
        });

        const available = batches.reduce(
          (sum, batch) => sum + batch.quantity,
          0,
        );

        if (available < item.quantity) {
          throw new Error(
            `Insufficient unexpired batch stock for ${medicine.genericName}.`,
          );
        }

        // Allocate requested quantity using FEFO.
        let remaining = item.quantity;

        const allocations: {
          id: string;
          quantity: number;
          unitPrice: Prisma.Decimal;
          gross: Prisma.Decimal;
          discount: Prisma.Decimal;
          totalPrice: Prisma.Decimal;
          saleDiscount: Prisma.Decimal;
          taxAmount: Prisma.Decimal;
        }[] = [];

        for (const batch of batches) {
          if (remaining <= 0) break;

          const quantity = Math.min(batch.quantity, remaining);

          // Each batch uses its own selling price.
          const unitPrice = decimal(
            batch.sellingPrice?.toString() ?? medicine.price.toString(),
          );

          const gross = unitPrice.mul(quantity).toDecimalPlaces(2);

          allocations.push({
            id: batch.id,
            quantity,
            unitPrice,
            gross,
            discount: decimal(0),
            totalPrice: gross,
            saleDiscount: decimal(0),
            taxAmount: decimal(0),
          });

          remaining -= quantity;
        }

        // Calculate total gross across all allocated batches.
        const grossTotal = allocations.reduce(
          (sum, allocation) => sum.add(allocation.gross),
          decimal(0),
        );

        const itemDiscount = decimal(item.discount);

        if (itemDiscount.gt(grossTotal)) {
          throw new Error(
            `Discount exceeds the value of ${medicine.genericName}.`,
          );
        }

        // Distribute item discount proportionally by batch value.
        const batchDiscounts = allocateProportionally(
          itemDiscount,
          allocations.map((allocation) => allocation.gross),
        );

        allocations.forEach((allocation, index) => {
          const batchDiscount = batchDiscounts[index];

          if (!batchDiscount) {
            throw new Error("Unable to calculate batch discount.");
          }

          allocation.discount = batchDiscount;
          allocation.totalPrice = allocation.gross
            .sub(batchDiscount)
            .toDecimalPlaces(2);
        });

        const lineNet = grossTotal.sub(itemDiscount).toDecimalPlaces(2);

        const taxRate = medicine.taxRate?.isActive
          ? decimal(medicine.taxRate.rate.toString())
          : decimal(0);

        preparedItems.push({
          medicineId: medicine.id,
          quantity: item.quantity,
          itemDiscount,
          lineNet,
          taxRate,
          batches: allocations,
        });

        subtotal = subtotal.add(grossTotal);
        itemDiscountTotal = itemDiscountTotal.add(itemDiscount);
        netBeforeSaleDiscount = netBeforeSaleDiscount.add(lineNet);
      }

      // 5. Validate overall discount
      const saleDiscount = decimal(data.discount);

      const amountBeforeSaleDiscount = netBeforeSaleDiscount;

      if (saleDiscount.gt(amountBeforeSaleDiscount)) {
        throw new Error(
          "Sale discount cannot exceed the remaining sale amount.",
        );
      }

      // 6. Calculate tax after both discounts
      let taxAmount = decimal(0);

      const saleDiscountAllocations = allocateProportionally(
        saleDiscount,
        preparedItems.map((item) => item.lineNet),
      );

      for (const [index, item] of preparedItems.entries()) {
        const allocatedDiscount = saleDiscountAllocations[index];

        if (!allocatedDiscount) {
          throw new Error("Unable to calculate sale discount allocation.");
        }

        // Calculate taxable amount for this medicine.
        const taxableAmount = item.lineNet
          .sub(allocatedDiscount)
          .toDecimalPlaces(2);

        // Preserve the existing POS tax calculation.
        const itemTax = taxableAmount
          .mul(item.taxRate)
          .div(100)
          .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

        taxAmount = taxAmount.add(itemTax);

        // Distribute sale-level discount across batch allocations.
        const batchSaleDiscounts = allocateProportionally(
          allocatedDiscount,
          item.batches.map((batch) => batch.totalPrice),
        );

        // Calculate each batch's taxable amount.
        const batchTaxableAmounts = item.batches.map((batch, batchIndex) => {
          const batchDiscount = batchSaleDiscounts[batchIndex];

          if (!batchDiscount) {
            throw new Error("Unable to calculate batch sale discount.");
          }

          return batch.totalPrice.sub(batchDiscount).toDecimalPlaces(2);
        });

        // Distribute the medicine's tax across its batch allocations.
        const batchTaxes = allocateProportionally(itemTax, batchTaxableAmounts);

        item.batches.forEach((batch, batchIndex) => {
          const batchDiscount = batchSaleDiscounts[batchIndex];
          const batchTax = batchTaxes[batchIndex];

          if (!batchDiscount || !batchTax) {
            throw new Error("Unable to calculate batch refund snapshots.");
          }

          batch.saleDiscount = batchDiscount;
          batch.taxAmount = batchTax;
        });
      }

      taxAmount = taxAmount.toDecimalPlaces(2);

      const totalDiscount = itemDiscountTotal.add(saleDiscount);

      const totalAmount = subtotal
        .sub(totalDiscount)
        .add(taxAmount)
        .toDecimalPlaces(2);

      if (!totalAmount.gt(0)) {
        throw new Error("Sale total must be greater than zero.");
      }

      // 7. Validate optional initial payment
      let initialPayment = decimal(0);
      let cashSession = null;

      if (data.payment) {
        initialPayment = decimal(data.payment.amount);

        if (initialPayment.gt(totalAmount)) {
          throw new Error("Payment cannot exceed the sale total.");
        }

        cashSession = await validateCashSession(
          tx,
          data.payment.cashSessionId,
          branchId,
          corporationId,
          data.payment.method,
        );
      }

      // 8. Create sale
      const sale = await tx.sale.create({
        data: {
          saleNumber: makeNumber("SAL"),
          status: "COMPLETED",
          subtotal,
          taxAmount,
          discount: totalDiscount,
          totalAmount,
          notes: data.notes ?? null,
          corporationId,
          branchId,
          userId,
          customerId: data.customerId ?? null,
          channel: "IN_STORE",
          paymentStatus: getPaymentStatus(initialPayment, totalAmount),
        },
      });

      // 9. Deduct inventory and create sale items
      for (const item of preparedItems) {
        for (const allocation of item.batches) {
          const updatedBatch = await tx.inventoryBatch.updateMany({
            where: {
              id: allocation.id,
              corporationId,
              branchId,
              quantity: { gte: allocation.quantity },
              expiryDate: { gt: new Date() },
            },
            data: {
              quantity: {
                decrement: allocation.quantity,
              },
            },
          });

          if (updatedBatch.count !== 1) {
            throw new Error("Stock changed during sale. Please retry.");
          }

          await tx.saleItem.create({
            data: {
              saleId: sale.id,
              corporationId,
              branchId,
              medicineId: item.medicineId,
              batchId: allocation.id,
              quantity: allocation.quantity,
              unitPrice: allocation.unitPrice,
              discount: allocation.discount,
              totalPrice: allocation.totalPrice,
              saleDiscount: allocation.saleDiscount,
              taxAmount: allocation.taxAmount,
            },
          });

          await tx.stockMovement.create({
            data: {
              type: "SALE",
              quantity: allocation.quantity,
              reference: sale.saleNumber,
              notes: "POS sale",
              corporationId,
              branchId,
              medicineId: item.medicineId,
              batchId: allocation.id,
            },
          });
        }

        const updatedInventory = await tx.inventory.updateMany({
          where: {
            branchId,
            medicineId: item.medicineId,
            corporationId,
            stockQuantity: { gte: item.quantity },
          },
          data: {
            stockQuantity: {
              decrement: item.quantity,
            },
          },
        });

        if (updatedInventory.count !== 1) {
          throw new Error("Inventory changed during sale. Please retry.");
        }
      }

      // 10. Record initial payment if supplied
      if (data.payment) {
        await tx.salePayment.create({
          data: {
            saleId: sale.id,
            corporationId,
            branchId,
            amount: new Prisma.Decimal(initialPayment),
            method: data.payment!.method,
            reference: data.payment!.reference ?? null,
            cashSessionId: cashSession?.id ?? null,
          },
        });

        if (cashSession) {
          await tx.cashMovement.create({
            data: {
              type: "SALE",
              amount: initialPayment,
              description: "POS sale payment",
              reference: sale.saleNumber,
              sessionId: cashSession.id,
            },
          });
        }
      }

      // 11. Generate invoice automatically
      await tx.invoice.create({
        data: {
          invoiceNumber: makeNumber("INV"),
          status: initialPayment.eq(totalAmount) ? "PAID" : "ISSUED",
          subtotal,
          taxAmount,
          discount: totalDiscount,
          totalAmount,
          saleId: sale.id,
          notes: data.notes ?? null,
        },
      });

      // 12. Return complete sale
      const completedSale = await tx.sale.findFirstOrThrow({
        where: {
          id: sale.id,
          corporationId,
          branchId,
        },
        include: {
          customer: true,
          items: {
            include: {
              medicine: true,
              batch: true,
            },
          },
          payments: true,
          invoice: true,
        },
      });

      await enqueueAuditOutbox(auditEvent, tx, completedSale.id);

      return completedSale;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};

export const getSales = async (
  corporationId: string,
  branchId?: string,
  page = 1,
  limit = 10,
) => {
  const where = {
    corporationId,
    ...(branchId ? { branchId } : {}),
  };

  const [sales, total] = await prisma.$transaction([
    prisma.sale.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { saleDate: "desc" },
      include: {
        customer: true,
        invoice: true,
        _count: {
          select: { items: true, payments: true },
        },
      },
    }),
    prisma.sale.count({ where }),
  ]);

  return {
    sales,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getSaleById = async (
  id: string,
  corporationId: string,
  branchId?: string,
) => {
  const sale = await prisma.sale.findFirst({
    where: {
      id,
      corporationId,
      ...(branchId ? { branchId } : {}),
    },
    include: {
      customer: true,
      items: {
        include: {
          medicine: true,
          batch: true,
        },
      },
      payments: true,
      invoice: true,
    },
  });

  if (!sale) throw new Error("Sale not found.");

  return sale;
};
