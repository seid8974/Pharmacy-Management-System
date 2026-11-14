import prisma from "../config/prisma";
import type { StockMovementQueryInput } from "../schemas/stockMovement.schema";

async function getMovementAccess(userId: string, requestedBranchId?: string) {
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
    throw new Error("You cannot access another branch's stock movements.");
  }

  return { branchId: user.branchId };
}

export const getAllStockMovements = async (
  data: StockMovementQueryInput,
  corporationId: string,
  userId: string,
) => {
  if (data.startDate && data.endDate && data.startDate > data.endDate) {
    throw new Error("Start date cannot be after end date.");
  }

  const access = await getMovementAccess(userId, data.branchId);

  const where = {
    ...access,
    ...(data.medicineId ? { medicineId: data.medicineId } : {}),
    ...(data.type ? { type: data.type } : {}),
    branch: { corporationId },
    medicine: { corporationId },
    ...(data.startDate || data.endDate
      ? {
          createdAt: {
            ...(data.startDate ? { gte: data.startDate } : {}),
            ...(data.endDate ? { lte: data.endDate } : {}),
          },
        }
      : {}),
  };

  const skip = (data.page - 1) * data.limit;

  const [movements, total] = await prisma.$transaction([
    prisma.stockMovement.findMany({
      where,
      include: {
        medicine: true,
        branch: true,
        batch: true,
      },
      orderBy: {
        createdAt: "desc",
      },
      skip,
      take: data.limit,
    }),
    prisma.stockMovement.count({ where }),
  ]);

  return {
    data: movements,
    pagination: {
      page: data.page,
      limit: data.limit,
      total,
      totalPages: Math.ceil(total / data.limit),
    },
  };
};

export const getStockMovementById = async (
  id: string,
  corporationId: string,
  userId: string,
) => {
  const movement = await prisma.stockMovement.findFirst({
    where: {
      id,
      branch: { corporationId },
      medicine: { corporationId },
    },
    include: {
      medicine: true,
      branch: true,
      batch: true,
    },
  });

  if (!movement) {
    return null;
  }

  const access = await getMovementAccess(userId, movement.branchId);

  if ("branchId" in access && access.branchId !== movement.branchId) {
    return null;
  }

  return movement;
};

export const getStockMovementsByMedicine = async (
  medicineId: string,
  corporationId: string,
  userId: string,
) => {
  return getAllStockMovements(
    { medicineId, page: 1, limit: 100 },
    corporationId,
    userId,
  );
};
