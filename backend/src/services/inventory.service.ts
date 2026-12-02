import prisma from "../config/prisma";
import type { InventoryQueryInput } from "../schemas/inventory.schema";

async function getInventoryAccess(
  userId: string,
  corporationId: string,
  requestedBranchId?: string,
) {
  const membership = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId: corporationId,
        userId,
      },
    },
    include: {
      memberRoles: {
        where: {
          roleDefinition: {
            organizationId: corporationId,
          },
        },
        select: {
          role: true,
          roleDefinition: {
            select: { name: true },
          },
        },
      },
    },
  });

  if (!membership) {
    throw new Error("You are not a member of this organization.");
  }

  const assignedRoles = new Set([
    membership.role,
    ...membership.memberRoles.flatMap((item) => [
      item.role,
      item.roleDefinition.name,
    ]),
  ]);

  const isHQAdmin = assignedRoles.has("HQ_ADMIN");

  if (isHQAdmin) {
    if (requestedBranchId) {
      const branch = await prisma.branch.findFirst({
        where: {
          id: requestedBranchId,
          corporationId,
          isActive: true,
        },
        select: { id: true },
      });

      if (!branch) {
        throw new Error("Branch not found or unavailable.");
      }
    }

    return {
      isHQAdmin: true,
      branchId: requestedBranchId ?? null,
    };
  }

  if (!membership.branchId) {
    throw new Error("You are not assigned to a branch.");
  }

  if (requestedBranchId && requestedBranchId !== membership.branchId) {
    throw new Error("You cannot access another branch's inventory.");
  }

  const branch = await prisma.branch.findFirst({
    where: {
      id: membership.branchId,
      corporationId,
      isActive: true,
    },
    select: { id: true },
  });

  if (!branch) {
    throw new Error("Your assigned branch is unavailable.");
  }

  return {
    isHQAdmin: false,
    branchId: branch.id,
  };
}

export const getAllInventory = async (
  data: InventoryQueryInput,
  corporationId: string,
  userId: string,
) => {
  const access = await getInventoryAccess(userId, corporationId, data.branchId);

  const inventory = await prisma.inventory.findMany({
    where: {
      corporationId,
      ...(access.branchId ? { branchId: access.branchId } : {}),
      ...(data.medicineId ? { medicineId: data.medicineId } : {}),
      branch: { corporationId },
      medicine: { corporationId },
    },
    include: {
      medicine: true,
      branch: true,
    },
    orderBy: {
      updatedAt: "desc",
    },
  });

  if (inventory.length === 0) {
    return [];
  }

  const branchIds = [...new Set(inventory.map((item) => item.branchId))];
  const medicineIds = [...new Set(inventory.map((item) => item.medicineId))];

  const batches = await prisma.inventoryBatch.findMany({
    where: {
      corporationId,
      branchId: { in: branchIds },
      medicineId: { in: medicineIds },
    },
    orderBy: {
      expiryDate: "asc",
    },
  });

  return inventory.map((item) => ({
    ...item,
    batches: batches.filter(
      (batch) =>
        batch.branchId === item.branchId &&
        batch.medicineId === item.medicineId,
    ),
  }));
};

export const getInventoryById = async (
  id: string,
  corporationId: string,
  userId: string,
) => {
  const inventory = await prisma.inventory.findFirst({
    where: {
      id,
      corporationId,
      branch: { corporationId },
      medicine: { corporationId },
    },
    include: {
      medicine: true,
      branch: true,
    },
  });

  if (!inventory) {
    return null;
  }

  const access = await getInventoryAccess(
    userId,
    corporationId,
    inventory.branchId,
  );

  if (access.branchId && access.branchId !== inventory.branchId) {
    return null;
  }

  const batches = await prisma.inventoryBatch.findMany({
    where: {
      corporationId,
      branchId: inventory.branchId,
      medicineId: inventory.medicineId,
    },
    orderBy: {
      expiryDate: "asc",
    },
  });

  return {
    ...inventory,
    batches,
  };
};

export const getLowStockInventory = async (
  data: InventoryQueryInput,
  corporationId: string,
  userId: string,
) => {
  const access = await getInventoryAccess(userId, corporationId, data.branchId);

  const inventory = await prisma.inventory.findMany({
    where: {
      corporationId,
      ...(access.branchId ? { branchId: access.branchId } : {}),
      ...(data.medicineId ? { medicineId: data.medicineId } : {}),
      branch: { corporationId },
      medicine: { corporationId },
    },
    include: {
      medicine: true,
      branch: true,
    },
    orderBy: {
      stockQuantity: "asc",
    },
  });

  return inventory.filter((item) => item.stockQuantity <= item.minimumStock);
};

export const getInventoryByMedicine = async (
  medicineId: string,
  corporationId: string,
  userId: string,
) => {
  return getAllInventory({ medicineId }, corporationId, userId);
};
