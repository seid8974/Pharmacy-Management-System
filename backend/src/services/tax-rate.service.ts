import { Prisma } from "@prisma/client";
import prisma from "../config/prisma";

import {
  CreateTaxRateInput,
  UpdateTaxRateInput,
} from "../schemas/tax-rate.schema";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

type Tx = Prisma.TransactionClient;

export const createTaxRate = async (
  corporationId: string,
  data: CreateTaxRateInput,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(
    async (tx: Tx) => {
      if (data.isDefault) {
        await tx.taxRate.updateMany({
          where: { corporationId },
          data: { isDefault: false },
        });
      }

      const taxRate = await tx.taxRate.create({
        data: {
          name: data.name,
          code: data.code,
          rate: new Prisma.Decimal(data.rate),
          description: data.description ?? null,
          isDefault: data.isDefault ?? false,
          corporationId,
        },
      });

      await enqueueAuditOutbox(auditEvent, tx, taxRate.id);

      return taxRate;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};

export const getTaxRates = async (corporationId: string) => {
  return prisma.taxRate.findMany({
    where: { corporationId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });
};

export const getTaxRateById = async (id: string, corporationId: string) => {
  const taxRate = await prisma.taxRate.findFirst({
    where: { id, corporationId },
    include: {
      _count: { select: { medicines: true } },
    },
  });

  if (!taxRate) throw new Error("Tax rate not found.");

  return taxRate;
};

export const updateTaxRate = async (
  id: string,
  corporationId: string,
  data: UpdateTaxRateInput,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const result = await tx.taxRate.updateMany({
      where: {
        id,
        corporationId,
      },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.code !== undefined && { code: data.code }),
        ...(data.rate !== undefined && {
          rate: new Prisma.Decimal(data.rate),
        }),
        ...(data.description !== undefined && {
          description: data.description,
        }),
      },
    });

    if (result.count === 0) {
      throw new Error("Tax rate not found.");
    }

    const updatedTaxRate = await tx.taxRate.findFirstOrThrow({
      where: { id, corporationId },
    });

    await enqueueAuditOutbox(auditEvent, tx, updatedTaxRate.id);

    return updatedTaxRate;
  });
};

export const setDefaultTaxRate = async (
  id: string,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(
    async (tx: Tx) => {
      const taxRate = await tx.taxRate.findFirst({
        where: {
          id,
          corporationId,
          isActive: true,
        },
      });

      if (!taxRate) {
        throw new Error("Active tax rate not found.");
      }

      await tx.taxRate.updateMany({
        where: { corporationId },
        data: { isDefault: false },
      });

      const result = await tx.taxRate.updateMany({
        where: {
          id,
          corporationId,
        },
        data: { isDefault: true },
      });

      if (result.count === 0) {
        throw new Error("Tax rate not found.");
      }

      const updatedTaxRate = await tx.taxRate.findFirstOrThrow({
        where: { id, corporationId },
      });

      await enqueueAuditOutbox(auditEvent, tx, updatedTaxRate.id);

      return updatedTaxRate;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};

export const updateTaxRateStatus = async (
  id: string,
  corporationId: string,
  isActive: boolean,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.taxRate.findFirst({
        where: { id, corporationId },
      });

      if (!existing) {
        throw new Error("Tax rate not found.");
      }

      if (!isActive && existing.isDefault) {
        throw new Error(
          "Set another default tax rate before deactivating this one.",
        );
      }

      const result = await tx.taxRate.updateMany({
        where: {
          id,
          corporationId,
        },
        data: { isActive },
      });

      if (result.count === 0) {
        throw new Error("Tax rate not found.");
      }

      const updatedTaxRate = await tx.taxRate.findFirstOrThrow({
        where: { id, corporationId },
      });

      await enqueueAuditOutbox(auditEvent, tx, updatedTaxRate.id);

      return updatedTaxRate;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};
