import { Prisma } from "@prisma/client";
import prisma from "../config/prisma";

type AuditClient = Pick<Prisma.TransactionClient, "auditLog">;

export type CreateAuditLogInput = {
  id: string;
  action: string;
  entity: string;
  entityId?: string;
  description?: string;
  metadata?: Prisma.InputJsonValue;
  performedById?: string;
  corporationId: string;
  ipAddress?: string;
  userAgent?: string;
};

/**
 * The stable ID makes retries safe when the database commits but the client
 * loses the acknowledgement.
 */
export const createAuditLog = async (
  data: CreateAuditLogInput,
  client: AuditClient = prisma,
) => {
  return client.auditLog.upsert({
    where: { id: data.id },
    create: {
      id: data.id,
      action: data.action,
      entity: data.entity,
      entityId: data.entityId ?? null,
      description: data.description ?? null,
      ...(data.metadata !== undefined && {
        metadata: data.metadata,
      }),
      performedById: data.performedById ?? null,
      corporationId: data.corporationId,
      ipAddress: data.ipAddress ?? null,
      userAgent: data.userAgent ?? null,
    },
    update: {},
  });
};

export type AuditLogFilters = {
  page: number;
  limit: number;
  action?: string;
  entity?: string;
  performedById?: string;
  startDate?: Date;
  endDate?: Date;
  userIds?: string[];
};

export const getAuditLogs = async (
  corporationId: string,
  filters: AuditLogFilters,
) => {
  const where: Prisma.AuditLogWhereInput = {
    corporationId,
    ...(filters.action && {
      action: { contains: filters.action, mode: "insensitive" },
    }),
    ...(filters.entity && {
      entity: { contains: filters.entity, mode: "insensitive" },
    }),
    ...(filters.performedById && {
      performedById: filters.performedById,
    }),
    ...(filters.startDate || filters.endDate
      ? {
          createdAt: {
            ...(filters.startDate && { gte: filters.startDate }),
            ...(filters.endDate && { lte: filters.endDate }),
          },
        }
      : {}),
    ...(filters.userIds && {
      performedById: { in: filters.userIds },
    }),
  };

  const [auditLogs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        performedBy: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return {
    auditLogs,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  };
};

export const getAuditLogById = async (
  id: string,
  corporationId: string,
  userIds?: string[],
) => {
  return prisma.auditLog.findFirst({
    where: {
      id,
      corporationId,
      ...(userIds && {
        performedById: { in: userIds },
      }),
    },
    include: {
      performedBy: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });
};
