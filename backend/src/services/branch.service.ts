import prisma from "../config/prisma";
import type {
  CreateBranchInput,
  UpdateBranchInput,
} from "../schemas/branch.schema";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

export const createBranch = async (
  corporationId: string,
  data: CreateBranchInput,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const corporation = await tx.corporation.findUnique({
      where: { id: corporationId },
      select: { id: true },
    });

    if (!corporation) {
      throw new Error("Corporation not found");
    }

    const existingBranch = await tx.branch.findFirst({
      where: {
        corporationId,
        code: data.code,
      },
    });

    if (existingBranch) {
      throw new Error("A branch with this code already exists");
    }

    const branch = await tx.branch.create({
      data: {
        name: data.name,
        code: data.code,
        corporationId,
        ...(data.address !== undefined && {
          address: data.address,
        }),
        ...(data.phone !== undefined && {
          phone: data.phone,
        }),
      },
    });

    await enqueueAuditOutbox(auditEvent, tx, branch.id, branch.id);

    return branch;
  });
};

export const getBranches = async (corporationId: string, branchId?: string) => {
  return prisma.branch.findMany({
    where: {
      corporationId,
      ...(branchId ? { id: branchId } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
};

export const getBranchById = async (
  corporationId: string,
  branchId: string,
) => {
  return prisma.branch.findFirst({
    where: {
      id: branchId,
      corporationId,
    },
  });
};

export const updateBranch = async (
  corporationId: string,
  branchId: string,
  data: UpdateBranchInput,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const branch = await tx.branch.findFirst({
      where: { id: branchId, corporationId },
    });

    if (!branch) {
      throw new Error("Branch not found");
    }

    if (data.code && data.code !== branch.code) {
      const existingBranch = await tx.branch.findFirst({
        where: {
          corporationId,
          code: data.code,
          NOT: { id: branchId },
        },
      });

      if (existingBranch) {
        throw new Error("A branch with this code already exists");
      }
    }

    const updatedBranch = await tx.branch.update({
      where: {
        id_corporationId: {
          id: branchId,
          corporationId,
        },
      },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.code !== undefined && { code: data.code }),
        ...(data.address !== undefined && {
          address: data.address,
        }),
        ...(data.phone !== undefined && {
          phone: data.phone,
        }),
      },
    });

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      updatedBranch.id,
      updatedBranch.id,
    );

    return updatedBranch;
  });
};

export const updateBranchStatus = async (
  corporationId: string,
  branchId: string,
  isActive: boolean,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const branch = await tx.branch.findFirst({
      where: { id: branchId, corporationId },
    });

    if (!branch) {
      throw new Error("Branch not found");
    }

    const updatedBranch = await tx.branch.update({
      where: {
        id_corporationId: {
          id: branchId,
          corporationId,
        },
      },
      data: { isActive },
    });

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      updatedBranch.id,
      updatedBranch.id,
    );

    return updatedBranch;
  });
};
