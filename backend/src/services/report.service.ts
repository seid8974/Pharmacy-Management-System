import { Prisma } from "@prisma/client";
import prisma from "../config/prisma";

type ReportFilters = {
  organizationId: string;
  branchId?: string;
  startDate?: string;
  endDate?: string;
};

const getDateRange = (
  filters: ReportFilters,
): Prisma.DateTimeFilter | undefined => {
  const dateFilter: Prisma.DateTimeFilter = {};

  if (filters.startDate) {
    dateFilter.gte = new Date(filters.startDate);
  }

  if (filters.endDate) {
    const end = new Date(filters.endDate);
    end.setUTCHours(23, 59, 59, 999);
    dateFilter.lte = end;
  }

  return Object.keys(dateFilter).length ? dateFilter : undefined;
};

const getBranchFilter = (filters: ReportFilters) =>
  filters.branchId ? { branchId: filters.branchId } : {};

const getSaleWhere = (filters: ReportFilters): Prisma.SaleWhereInput => {
  const dateRange = getDateRange(filters);
  return {
    corporationId: filters.organizationId,
    ...getBranchFilter(filters),
    ...(dateRange ? { saleDate: dateRange } : {}),
    status: {
      in: ["COMPLETED", "PARTIALLY_REFUNDED", "REFUNDED"],
    },
  };
};

const getPurchaseWhere = (
  filters: ReportFilters,
): Prisma.PurchaseWhereInput => {
  const dateRange = getDateRange(filters);
  return {
    corporationId: filters.organizationId,
    ...getBranchFilter(filters),
    ...(dateRange ? { purchaseDate: dateRange } : {}),
    status: {
      not: "CANCELLED",
    },
  };
};

// --------------------------------------------------
// COMPLETED RETURN METRICS
// --------------------------------------------------

const getCompletedReturns = async (filters: ReportFilters) => {
  return prisma.saleReturn.findMany({
    where: {
      status: "COMPLETED",
      sale: {
        is: getSaleWhere(filters),
      },
    },
    include: {
      refund: true,
      items: {
        include: {
          saleItem: {
            select: {
              id: true,
              quantity: true,
              taxAmount: true,
            },
          },
          batch: {
            select: {
              purchasePrice: true,
            },
          },
        },
      },
    },
  });
};

const getReturnMetrics = async (filters: ReportFilters) => {
  const returns = await getCompletedReturns(filters);

  let returnedSalesValue = 0;
  let actualRefunds = 0;
  const returnedQuantitiesBySaleItem = new Map<
    string,
    { originalQuantity: number; quantity: number; taxAmount: Prisma.Decimal }
  >();

  for (const saleReturn of returns) {
    for (const item of saleReturn.items) {
      returnedSalesValue += Number(item.totalAmount);
      const current = returnedQuantitiesBySaleItem.get(item.saleItem.id);
      returnedQuantitiesBySaleItem.set(item.saleItem.id, {
        originalQuantity: item.saleItem.quantity,
        quantity: (current?.quantity ?? 0) + item.quantity,
        taxAmount: item.saleItem.taxAmount,
      });
    }

    // Only count money actually refunded successfully.
    if (saleReturn.refund?.status === "COMPLETED") {
      actualRefunds += Number(saleReturn.refund.amount ?? 0);
    }
  }

  const returnedTaxAmount = [...returnedQuantitiesBySaleItem.values()].reduce(
    (total, item) => {
      const quantity = Math.min(item.quantity, item.originalQuantity);
      const tax = item.taxAmount
        .mul(quantity)
        .div(item.originalQuantity)
        .toDecimalPlaces(2);
      return total + Number(tax);
    },
    0,
  );

  return {
    returnedSalesValue,
    returnedTaxAmount,
    actualRefunds,
    completedReturnCount: returns.length,
  };
};

// --------------------------------------------------
// COST OF GOODS SOLD
// --------------------------------------------------

const getCostOfGoodsSold = async (filters: ReportFilters) => {
  const [items, returns] = await Promise.all([
    prisma.saleItem.findMany({
      where: {
        sale: {
          is: getSaleWhere(filters),
        },
      },
      include: {
        batch: {
          select: {
            purchasePrice: true,
          },
        },
      },
    }),

    getCompletedReturns(filters),
  ]);

  // Original cost of all sold items.
  const originalCogs = items.reduce((total, item) => {
    const purchasePrice = Number(item.batch?.purchasePrice ?? 0);
    return total + purchasePrice * Number(item.quantity);
  }, 0);

  // Reverse COGS only for completed returns that were restocked.
  const restockedCost = returns.reduce((total, saleReturn) => {
    const returnCost = saleReturn.items.reduce(
      (itemTotal, item) => {
        if (!item.restock) return itemTotal;

        const purchasePrice = Number(item.batch?.purchasePrice ?? 0);

        return itemTotal + purchasePrice * Number(item.quantity);
      },
      0,
    );

    return total + returnCost;
  }, 0);

  return Math.max(0, originalCogs - restockedCost);
};

// --------------------------------------------------
// PAID EXPENSES
// --------------------------------------------------

const getPaidExpenses = async (filters: ReportFilters) => {
  const dateRange = getDateRange(filters);
  const result = await prisma.expense.aggregate({
    where: {
      corporationId: filters.organizationId,
      ...getBranchFilter(filters),
      ...(dateRange ? { expenseDate: dateRange } : {}),
      status: "PAID",
    },
    _sum: {
      amount: true,
    },
  });

  return Number(result._sum.amount ?? 0);
};

// --------------------------------------------------
// DASHBOARD SUMMARY
// --------------------------------------------------

export const getDashboardReport = async (filters: ReportFilters) => {
  const saleWhere = getSaleWhere(filters);
  const purchaseWhere = getPurchaseWhere(filters);

  const [
    sales,
    purchases,
    returnMetrics,
    cogs,
    expenses,
    inventory,
    lowStockCount,
    expiringBatches,
  ] = await Promise.all([
    prisma.sale.aggregate({
      where: saleWhere,
      _count: { id: true },
      _sum: {
        totalAmount: true,
        taxAmount: true,
        discount: true,
      },
    }),

    prisma.purchase.aggregate({
      where: purchaseWhere,
      _count: { id: true },
      _sum: {
        totalAmount: true,
      },
    }),

    getReturnMetrics(filters),
    getCostOfGoodsSold(filters),
    getPaidExpenses(filters),

    prisma.inventoryBatch.findMany({
      where: {
        branch: {
          corporationId: filters.organizationId,
        },
        ...getBranchFilter(filters),
        quantity: {
          gt: 0,
        },
      },
      select: {
        quantity: true,
        purchasePrice: true,
      },
    }),

    prisma.inventory.count({
      where: {
        branch: {
          corporationId: filters.organizationId,
        },
        ...getBranchFilter(filters),
        stockQuantity: {
          lte: prisma.inventory.fields.minimumStock,
        },
      },
    }),

    prisma.inventoryBatch.count({
      where: {
        branch: {
          corporationId: filters.organizationId,
        },
        ...getBranchFilter(filters),
        quantity: {
          gt: 0,
        },
        expiryDate: {
          gte: new Date(),
          lte: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
        },
      },
    }),
  ]);

  const grossSales = Number(sales._sum.totalAmount ?? 0);
  const grossTax = Number(sales._sum.taxAmount ?? 0);
  const grossRevenueExcludingTax = grossSales - grossTax;
  const returnedRevenueExcludingTax =
    returnMetrics.returnedSalesValue - returnMetrics.returnedTaxAmount;
  const netRevenueExcludingTax =
    grossRevenueExcludingTax - returnedRevenueExcludingTax;

  const netSales = grossSales - returnMetrics.returnedSalesValue;

  const inventoryValue = inventory.reduce(
    (total, batch) =>
      total + Number(batch.quantity) * Number(batch.purchasePrice),
    0,
  );

  return {
    sales: {
      transactionCount: sales._count.id,
      grossSales,
      returnedSalesValue: returnMetrics.returnedSalesValue,
      refunds: returnMetrics.actualRefunds,
      completedReturnCount: returnMetrics.completedReturnCount,
      netSales,
      grossRevenueExcludingTax,
      netRevenueExcludingTax,
      taxCollected: grossTax,
      taxRefunded: returnMetrics.returnedTaxAmount,
      netTaxCollected: grossTax - returnMetrics.returnedTaxAmount,
      discounts: Number(sales._sum.discount ?? 0),
    },

    purchases: {
      purchaseCount: purchases._count.id,
      totalAmount: Number(purchases._sum.totalAmount ?? 0),
    },

    profitability: {
      costOfGoodsSold: cogs,
      grossProfit: netRevenueExcludingTax - cogs,
      operatingExpenses: expenses,
      netProfit: netRevenueExcludingTax - cogs - expenses,
    },

    inventory: {
      inventoryValue,
      lowStockCount,
      expiringWithin90Days: expiringBatches,
    },
  };
};

// --------------------------------------------------
// SALES REPORT
// --------------------------------------------------

export const getSalesReport = async (
  filters: ReportFilters,
  page: number,
  limit: number,
) => {
  const where = getSaleWhere(filters);
  const skip = (page - 1) * limit;

  const [sales, total, summary, returnMetrics] = await Promise.all([
    prisma.sale.findMany({
      where,
      include: {
        branch: {
          select: {
            id: true,
            name: true,
          },
        },
        items: {
          include: {
            medicine: {
              select: {
                id: true,
                genericName: true,
                brandName: true,
              },
            },
          },
        },
        payments: true,
      },
      orderBy: {
        saleDate: "desc",
      },
      skip,
      take: limit,
    }),

    prisma.sale.count({ where }),

    prisma.sale.aggregate({
      where,
      _sum: {
        subtotal: true,
        taxAmount: true,
        discount: true,
        totalAmount: true,
      },
    }),

    getReturnMetrics(filters),
  ]);

  const grossSales = Number(summary._sum.totalAmount ?? 0);
  const grossTax = Number(summary._sum.taxAmount ?? 0);
  const returnedRevenueExcludingTax =
    returnMetrics.returnedSalesValue - returnMetrics.returnedTaxAmount;

  return {
    summary: {
      transactionCount: total,
      subtotal: Number(summary._sum.subtotal ?? 0),
      taxAmount: Number(summary._sum.taxAmount ?? 0),
      discount: Number(summary._sum.discount ?? 0),
      grossSales,
      returnedSalesValue: returnMetrics.returnedSalesValue,
      refunds: returnMetrics.actualRefunds,
      completedReturnCount: returnMetrics.completedReturnCount,
      netSales: grossSales - returnMetrics.returnedSalesValue,
      netRevenueExcludingTax:
        grossSales - grossTax - returnedRevenueExcludingTax,
      taxRefunded: returnMetrics.returnedTaxAmount,
      netTaxCollected: grossTax - returnMetrics.returnedTaxAmount,
    },

    sales,

    pagination: {
      currentPage: page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// --------------------------------------------------
// PURCHASE REPORT
// --------------------------------------------------

export const getPurchasesReport = async (
  filters: ReportFilters,
  page: number,
  limit: number,
) => {
  const where = getPurchaseWhere(filters);
  const skip = (page - 1) * limit;

  const [purchases, total, summary] = await Promise.all([
    prisma.purchase.findMany({
      where,
      include: {
        supplier: {
          select: {
            id: true,
            name: true,
          },
        },
        branch: {
          select: {
            id: true,
            name: true,
          },
        },
        items: true,
        payments: true,
      },
      orderBy: {
        purchaseDate: "desc",
      },
      skip,
      take: limit,
    }),

    prisma.purchase.count({ where }),

    prisma.purchase.groupBy({
      by: ["status"],
      where,
      _count: {
        id: true,
      },
      _sum: {
        totalAmount: true,
      },
    }),
  ]);

  return {
    summary: summary.map((item) => ({
      status: item.status,
      purchaseCount: item._count.id,
      totalAmount: Number(item._sum.totalAmount ?? 0),
    })),

    purchases,

    pagination: {
      currentPage: page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// --------------------------------------------------
// PROFIT AND LOSS REPORT
// --------------------------------------------------

export const getProfitLossReport = async (filters: ReportFilters) => {
  const [sales, returnMetrics, cogs, expenses, purchases] = await Promise.all([
    prisma.sale.aggregate({
      where: getSaleWhere(filters),
      _sum: {
        totalAmount: true,
        taxAmount: true,
      },
    }),

    getReturnMetrics(filters),
    getCostOfGoodsSold(filters),
    getPaidExpenses(filters),

    prisma.purchase.aggregate({
      where: getPurchaseWhere(filters),
      _sum: {
        totalAmount: true,
      },
    }),
  ]);

  const grossSales = Number(sales._sum.totalAmount ?? 0);
  const grossTax = Number(sales._sum.taxAmount ?? 0);
  const grossRevenueExcludingTax = grossSales - grossTax;
  const returnedRevenueExcludingTax =
    returnMetrics.returnedSalesValue - returnMetrics.returnedTaxAmount;
  const netSales = grossRevenueExcludingTax - returnedRevenueExcludingTax;

  const grossProfit = netSales - cogs;
  const netProfit = grossProfit - expenses;

  return {
    revenue: {
      grossSales,
      returnedSalesValue: returnMetrics.returnedSalesValue,
      refunds: returnMetrics.actualRefunds,
      completedReturnCount: returnMetrics.completedReturnCount,
      netSales,
      grossRevenueExcludingTax,
      returnedRevenueExcludingTax,
      taxAmount: grossTax,
      taxRefunded: returnMetrics.returnedTaxAmount,
      netTaxCollected: grossTax - returnMetrics.returnedTaxAmount,
    },

    costs: {
      costOfGoodsSold: cogs,
      operatingExpenses: expenses,
      purchaseOrdersTotal: Number(purchases._sum.totalAmount ?? 0),
    },

    profit: {
      grossProfit,
      netProfit,
    },
  };
};

// --------------------------------------------------
// INVENTORY REPORT
// --------------------------------------------------

export const getInventoryReport = async (filters: ReportFilters) => {
  const branchWhere = {
    branch: {
      corporationId: filters.organizationId,
    },
    ...getBranchFilter(filters),
  };

  const [batches, inventory, expiredBatches, expiringBatches] =
    await Promise.all([
      prisma.inventoryBatch.findMany({
        where: {
          ...branchWhere,
          quantity: {
            gt: 0,
          },
        },
        include: {
          medicine: {
            select: {
              id: true,
              genericName: true,
              brandName: true,
              strength: true,
            },
          },
          branch: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: {
          expiryDate: "asc",
        },
      }),

      prisma.inventory.findMany({
        where: branchWhere,
        include: {
          medicine: {
            select: {
              id: true,
              genericName: true,
              brandName: true,
            },
          },
          branch: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      }),

      prisma.inventoryBatch.count({
        where: {
          ...branchWhere,
          quantity: { gt: 0 },
          expiryDate: { lt: new Date() },
        },
      }),

      prisma.inventoryBatch.count({
        where: {
          ...branchWhere,
          quantity: { gt: 0 },
          expiryDate: {
            gte: new Date(),
            lte: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
          },
        },
      }),
    ]);

  const inventoryValue = batches.reduce(
    (total, batch) =>
      total + Number(batch.quantity) * Number(batch.purchasePrice),
    0,
  );

  const lowStock = inventory.filter(
    (item) => Number(item.stockQuantity) <= Number(item.minimumStock),
  );

  return {
    summary: {
      medicineCount: inventory.length,
      batchCount: batches.length,
      inventoryValue,
      lowStockCount: lowStock.length,
      expiredBatchCount: expiredBatches,
      expiringWithin90Days: expiringBatches,
    },

    lowStock,
    batches,
  };
};

// --------------------------------------------------
// BEST-SELLING MEDICINES
// --------------------------------------------------

export const getBestSellingMedicines = async (
  filters: ReportFilters,
  page: number,
  limit: number,
) => {
  const [items, returns] = await Promise.all([
    prisma.saleItem.findMany({
      where: {
        sale: {
          is: getSaleWhere(filters),
        },
      },
      include: {
        medicine: {
          select: {
            id: true,
            genericName: true,
            brandName: true,
            strength: true,
            dosageForm: true,
          },
        },
      },
    }),

    prisma.saleReturn.findMany({
      where: {
        status: "COMPLETED",
        sale: {
          is: getSaleWhere(filters),
        },
      },
      include: {
        items: {
          select: {
            quantity: true,
            saleItem: {
              select: {
                id: true,
                medicineId: true,
                quantity: true,
                totalPrice: true,
              },
            },
          },
        },
      },
    }),
  ]);

  type BestSellingMedicine = {
    medicine: (typeof items)[number]["medicine"];
    quantitySold: number;
    salesAmount: number;
    itemCount: number;
  };
  const grouped = new Map<string, BestSellingMedicine>();
  const returnedQuantitiesBySaleItem = new Map<
    string,
    {
      medicineId: string;
      quantity: number;
      saleItemQuantity: number;
      totalPrice: number;
    }
  >();

  for (const item of items) {
    const medicineId = item.medicineId;

    if (!grouped.has(medicineId)) {
      grouped.set(medicineId, {
        medicine: item.medicine,
        quantitySold: 0,
        salesAmount: 0,
        itemCount: 0,
      });
    }

    const current = grouped.get(medicineId);
    if (!current) continue;

    current.quantitySold += Number(item.quantity);
    current.salesAmount += Number(item.totalPrice);
    current.itemCount += 1;
  }

  // Subtract completed returns from net units sold and sales amount.
  for (const saleReturn of returns) {
    for (const item of saleReturn.items) {
      const saleItem = item.saleItem;
      const returned = returnedQuantitiesBySaleItem.get(saleItem.id);

      if (returned) {
        returned.quantity += Number(item.quantity);
      } else {
        returnedQuantitiesBySaleItem.set(saleItem.id, {
          medicineId: saleItem.medicineId,
          quantity: Number(item.quantity),
          saleItemQuantity: saleItem.quantity,
          totalPrice: Number(saleItem.totalPrice),
        });
      }
    }
  }

  for (const returned of returnedQuantitiesBySaleItem.values()) {
    const current = grouped.get(returned.medicineId);
    if (!current) continue;

    current.quantitySold = Math.max(
      0,
      current.quantitySold - returned.quantity,
    );

    const returnedAmount =
      returned.quantity >= returned.saleItemQuantity
        ? returned.totalPrice
        : Math.round(
            (returned.totalPrice * returned.quantity) /
              returned.saleItemQuantity *
              100,
          ) / 100;

    current.salesAmount = Math.max(
      0,
      current.salesAmount - returnedAmount,
    );
  }

  const result = Array.from(grouped.values()).sort(
    (a, b) => b.quantitySold - a.quantitySold,
  );

  const total = result.length;
  const skip = (page - 1) * limit;

  return {
    medicines: result.slice(skip, skip + limit),

    pagination: {
      currentPage: page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// --------------------------------------------------
// SALES TRENDS
// --------------------------------------------------

export const getSalesTrends = async (
  filters: ReportFilters,
  interval: "daily" | "monthly",
) => {
  const sales = await prisma.sale.findMany({
    where: getSaleWhere(filters),
    select: {
      saleDate: true,
      totalAmount: true,
      taxAmount: true,
    },
    orderBy: {
      saleDate: "asc",
    },
  });

  const grouped = new Map<
    string,
    { transactionCount: number; totalSales: number; taxAmount: number }
  >();

  for (const sale of sales) {
    const date = new Date(sale.saleDate);

    const key =
      interval === "monthly"
        ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
        : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

    if (!grouped.has(key)) {
      grouped.set(key, {
        transactionCount: 0,
        totalSales: 0,
        taxAmount: 0,
      });
    }

    const current = grouped.get(key)!;

    current.transactionCount += 1;
    current.totalSales += Number(sale.totalAmount);
    current.taxAmount += Number(sale.taxAmount);
  }

  return Array.from(grouped.entries()).map(([date, values]) => ({
    date,
    ...values,
  }));
};

// --------------------------------------------------
// BRANCH VALIDATION
// --------------------------------------------------

export const branchBelongsToOrganization = async (
  branchId: string,
  organizationId: string,
) => {
  return prisma.branch.findFirst({
    where: {
      id: branchId,
      corporationId: organizationId,
      isActive: true,
    },
    select: {
      id: true,
    },
  });
};
