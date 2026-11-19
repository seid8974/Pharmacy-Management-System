import prisma from "../config/prisma";
import { Prisma } from "@prisma/client";
import type {
  CreateCustomerInput,
  UpdateCustomerInput,
} from "../schemas/customer.schema";

export const createCustomer = async (
  data: CreateCustomerInput,
  corporationId: string,
) => {
  const customerData: Prisma.CustomerUncheckedCreateInput = {
    firstName: data.firstName,
    lastName: data.lastName,
    phone: data.phone,
    corporationId,

    ...(data.email !== undefined ? { email: data.email } : {}),
    ...(data.address !== undefined ? { address: data.address } : {}),
    ...(data.dateOfBirth !== undefined
      ? { dateOfBirth: data.dateOfBirth }
      : {}),
    ...(data.gender !== undefined ? { gender: data.gender } : {}),
    ...(data.notes !== undefined ? { notes: data.notes } : {}),
  };

  return prisma.customer.create({
    data: customerData,
  });
};

export const getCustomers = async (
  corporationId: string,
  search?: string,
  page = 1,
  limit = 10,
) => {
  const skip = (page - 1) * limit;

  const where = {
    corporationId,
    ...(search
      ? {
          OR: [
            { firstName: { contains: search, mode: "insensitive" as const } },
            { lastName: { contains: search, mode: "insensitive" as const } },
            { phone: { contains: search } },
            { email: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [customers, total] = await prisma.$transaction([
    prisma.customer.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            sales: true,
          },
        },
      },
    }),
    prisma.customer.count({ where }),
  ]);

  return {
    customers,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getCustomerById = async (id: string, corporationId: string) => {
  const customer = await prisma.customer.findFirst({
    where: {
      id,
      corporationId,
    },
    include: {
      addresses: true,
      _count: {
        select: {
          sales: true,
          marketplaceOrders: true,
        },
      },
    },
  });

  if (!customer) {
    throw new Error("Customer not found.");
  }

  return customer;
};

export const updateCustomer = async (
  id: string,
  data: UpdateCustomerInput,
  corporationId: string,
) => {
  const customer = await prisma.customer.findFirst({
    where: {
      id,
      corporationId,
    },
  });

  if (!customer) {
    throw new Error("Customer not found.");
  }

  const updateData: Prisma.CustomerUpdateInput = {
    ...(data.firstName !== undefined
      ? { firstName: data.firstName }
      : {}),
    ...(data.lastName !== undefined
      ? { lastName: data.lastName }
      : {}),
    ...(data.email !== undefined ? { email: data.email } : {}),
    ...(data.phone !== undefined ? { phone: data.phone } : {}),
    ...(data.address !== undefined ? { address: data.address } : {}),
    ...(data.dateOfBirth !== undefined
      ? { dateOfBirth: data.dateOfBirth }
      : {}),
    ...(data.gender !== undefined ? { gender: data.gender } : {}),
    ...(data.notes !== undefined ? { notes: data.notes } : {}),
    ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
  };

  return prisma.customer.update({
    where: { id },
    data: updateData,
  });
};

export const deactivateCustomer = async (id: string, corporationId: string) => {
  const customer = await prisma.customer.findFirst({
    where: {
      id,
      corporationId,
    },
  });

  if (!customer) {
    throw new Error("Customer not found.");
  }

  return prisma.customer.update({
    where: { id },
    data: { isActive: false },
  });
};
