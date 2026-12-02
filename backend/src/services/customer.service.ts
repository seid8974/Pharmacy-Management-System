import prisma from "../config/prisma";
import { Prisma } from "@prisma/client";
import type {
  CreateCustomerInput,
  UpdateCustomerInput,
} from "../schemas/customer.schema";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

export const createCustomer = async (
  data: CreateCustomerInput,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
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

  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.create({
      data: customerData,
    });

    await enqueueAuditOutbox(auditEvent, tx, customer.id);

    return customer;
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
  auditEvent: AuditOutboxEvent,
) => {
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

  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findFirst({
      where: {
        id,
        corporationId,
      },
    });

    if (!customer) {
      throw new Error("Customer not found.");
    }

    const updatedCustomer = await tx.customer.update({
      where: {
        id_corporationId: {
          id,
          corporationId,
        },
      },
      data: updateData,
    });

    await enqueueAuditOutbox(auditEvent, tx, updatedCustomer.id);

    return updatedCustomer;
  });
};

export const deactivateCustomer = async (
  id: string,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findFirst({
      where: {
        id,
        corporationId,
      },
    });

    if (!customer) {
      throw new Error("Customer not found.");
    }

    const deactivatedCustomer = await tx.customer.update({
      where: {
        id_corporationId: {
          id,
          corporationId,
        },
      },
      data: { isActive: false },
    });

    await enqueueAuditOutbox(auditEvent, tx, deactivatedCustomer.id);

    return deactivatedCustomer;
  });
};
