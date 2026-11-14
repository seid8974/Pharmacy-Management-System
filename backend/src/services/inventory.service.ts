import prisma from "../config/prisma";
import type { InventoryQueryInput } from "../schemas/inventory.schema";

async function getInventoryAccess(
  userId: string,
  corporationId: string,
  requestedBranchId?: string,
) {
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: true },
  });

  const isHQAdmin = userRoles.some((item) => item.role.name === "HQ_ADMIN");

  if (isHQAdmin) {
    return requestedBranchId ? { branchId: requestedBranchId } : {};
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { branchId: true },
  });

  if (!user?.branchId) {
    throw new Error("You are not assigned to a branch.");
  }

  if (requestedBranchId && requestedBranchId !== user.branchId) {
    throw new Error("You cannot access another branch's inventory.");
  }

  return { branchId: user.branchId };
}

export const getAllInventory = async (
  data: InventoryQueryInput,
  corporationId: string,
  userId: string,
) => {
  const access = await getInventoryAccess(userId, corporationId, data.branchId);

  const inventory = await prisma.inventory.findMany({
    where: {
      ...access,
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

  if ("branchId" in access && access.branchId !== inventory.branchId) {
    return null;
  }

  const batches = await prisma.inventoryBatch.findMany({
    where: {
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
      ...access,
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
