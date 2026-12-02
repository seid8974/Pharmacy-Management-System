import prisma from "../config/prisma";

import {
  CreateCorporationInput,
  UpdateCorporationInput,
  CreateBranchInput,
  UpdateBranchInput,
} from "../schemas/corporation.schema";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

// ==========================================
// CORPORATION SERVICES
// ==========================================

// Create a new corporation
export const createCorporation = async (
  data: CreateCorporationInput,
  createAuditEvent: (corporationId: string) => AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const corporation = await tx.corporation.create({
      data: {
        name: data.name,
        email: data.email ?? null,
        phone: data.phone ?? null,
        address: data.address ?? null,
      },
    });

    await enqueueAuditOutbox(
      createAuditEvent(corporation.id),
      tx,
      corporation.id,
    );

    return corporation;
  });
};

// Get all corporations
export const getAllCorporations = async (corporationId: string) => {
  return await prisma.corporation.findMany({
    where: { id: corporationId },
    include: {
      branches: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
};

// Get corporation by ID
export const getCorporationById = async (id: string, corporationId: string) => {
  if (id !== corporationId) {
    return null;
  }

  return await prisma.corporation.findUnique({
    where: { id: corporationId },
    include: {
      branches: true,
      users: {
        select: {
          id: true,
          name: true,
          branchId: true,
          status: true,
        },
      },
    },
  });
};

// Update corporation
export const updateCorporation = async (
  id: string,
  data: UpdateCorporationInput,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  // Ensure the requested corporation belongs to the logged-in user
  if (id !== corporationId) {
    throw new Error("Corporation not found");
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.corporation.findFirst({
      where: {
        id: corporationId,
      },
    });

    if (!existing) {
      throw new Error("Corporation not found");
    }

    const updatedCorporation = await tx.corporation.update({
      where: { id: corporationId },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.email !== undefined && { email: data.email }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.address !== undefined && { address: data.address }),
      },
    });

    await enqueueAuditOutbox(auditEvent, tx, updatedCorporation.id);

    return updatedCorporation;
  });
};

export const deactivateCorporation = async (
  id: string,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  if (id !== corporationId) {
    throw new Error("Corporation not found");
  }

  return prisma.$transaction(async (tx) => {
    const deactivated = await tx.corporation.updateMany({
      where: {
        id: corporationId,
        isActive: true,
      },
      data: { isActive: false },
    });

    if (deactivated.count !== 1) {
      throw new Error("Corporation not found or already inactive");
    }

    const corporation = await tx.corporation.findUniqueOrThrow({
      where: { id: corporationId },
    });

    await enqueueAuditOutbox(auditEvent, tx, corporation.id);

    return corporation;
  });
};

// ==========================================
// BRANCH SERVICES
// ==========================================

// Create a branch
export const createBranch = async (
  data: CreateBranchInput,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const corporation = await tx.corporation.findUnique({
      where: { id: corporationId },
    });

    if (!corporation) {
      throw new Error("Corporation not found");
    }

    const branch = await tx.branch.create({
      data: {
        name: data.name,
        code: data.code,
        address: data.address ?? null,
        phone: data.phone ?? null,
        corporationId,
      },
    });

    await enqueueAuditOutbox(auditEvent, tx, branch.id, branch.id);

    return branch;
  });
};

// Get all branches of a corporation
export const getBranchesByCorporation = async (corporationId: string) => {
  return await prisma.branch.findMany({
    where: { corporationId },
    orderBy: {
      createdAt: "desc",
    },
  });
};

// Get branch by ID
export const getBranchById = async (id: string, corporationId: string) => {
  return await prisma.branch.findUnique({
    where: { id, corporationId },
    include: {
      corporation: true,
    },
  });
};

// Update branch
export const updateBranch = async (
  id: string,
  data: UpdateBranchInput,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.branch.findFirst({
      where: {
        id,
        corporationId,
      },
    });

    if (!existing) {
      throw new Error("Branch not found");
    }

    const branch = await tx.branch.update({
      where: {
        id_corporationId: {
          id,
          corporationId,
        },
      },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.code !== undefined && { code: data.code }),
        ...(data.address !== undefined && { address: data.address }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
      },
    });

    await enqueueAuditOutbox(auditEvent, tx, branch.id, branch.id);

    return branch;
  });
};

// Activate or deactivate a branch
export const updateBranchStatus = async (
  id: string,
  isActive: boolean,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.branch.findFirst({
      where: {
        id,
        corporationId,
      },
    });

    if (!existing) {
      throw new Error("Branch not found");
    }

    const branch = await tx.branch.update({
      where: {
        id_corporationId: {
          id,
          corporationId,
        },
      },
      data: { isActive },
    });

    await enqueueAuditOutbox(auditEvent, tx, branch.id, branch.id);

    return branch;
  });
};
