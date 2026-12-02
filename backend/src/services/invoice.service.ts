import prisma from "../config/prisma";

export const getInvoices = async (
  corporationId: string,
  branchId?: string,
  page = 1,
  limit = 10,
) => {
  const where = {
    sale: {
      corporationId,
      ...(branchId ? { branchId } : {}),
    },
  };

  const [invoices, total] = await prisma.$transaction([
    prisma.invoice.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { issueDate: "desc" },
      include: {
        sale: {
          include: {
            customer: true,
            branch: true,
          },
        },
      },
    }),
    prisma.invoice.count({ where }),
  ]);

  return {
    invoices,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getInvoiceById = async (
  id: string,
  corporationId: string,
  branchId?: string,
) => {
  const invoice = await prisma.invoice.findFirst({
    where: {
      id,
      sale: {
        corporationId,
        ...(branchId ? { branchId } : {}),
      },
    },
    include: {
      sale: {
        include: {
          customer: true,
          branch: true,
          user: {
            select: {
              id: true,
              name: true,
            },
          },
          items: {
            include: {
              medicine: true,
              batch: true,
            },
          },
          payments: true,
        },
      },
    },
  });

  if (!invoice) throw new Error("Invoice not found.");

  return invoice;
};