import prisma from "../config/prisma";
import type {
  CreateBranchInput,
  UpdateBranchInput,
} from "../schemas/branch.schema";

export const createBranch = async (
  corporationId: string,
  data: CreateBranchInput,
) => {
  const corporation = await prisma.corporation.findUnique({
    where: { id: corporationId },
    select: { id: true },
  });

  if (!corporation) {
    throw new Error("Corporation not found");
  }

  const existingBranch = await prisma.branch.findFirst({
    where: {
      corporationId,
      code: data.code,
    },
  });

  if (existingBranch) {
    throw new Error("A branch with this code already exists");
  }

  return prisma.branch.create({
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
) => {
  const branch = await getBranchById(corporationId, branchId);

  if (!branch) {
    throw new Error("Branch not found");
  }

  if (data.code && data.code !== branch.code) {
    const existingBranch = await prisma.branch.findFirst({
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

  return prisma.branch.update({
    where: { id: branchId },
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
};

export const updateBranchStatus = async (
  corporationId: string,
  branchId: string,
  isActive: boolean,
) => {
  const branch = await getBranchById(corporationId, branchId);

  if (!branch) {
    throw new Error("Branch not found");
  }

  return prisma.branch.update({
    where: { id: branchId },
    data: { isActive },
  });
};
