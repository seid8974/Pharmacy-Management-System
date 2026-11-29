import prisma from "../config/prisma";
import type { StockMovementQueryInput } from "../schemas/stockMovement.schema";

async function getMovementAccess(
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
    throw new Error("You cannot access another branch's stock movements.");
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

function assertMovementBatchConsistency(
  movement: {
    branchId: string;
    medicineId: string;
    batch: {
      corporationId: string;
      branchId: string;
      medicineId: string;
    } | null;
  },
  corporationId: string,
) {
  if (
    movement.batch &&
    (movement.batch.corporationId !== corporationId ||
      movement.batch.branchId !== movement.branchId ||
      movement.batch.medicineId !== movement.medicineId)
  ) {
    throw new Error(
      "Stock movement has an inconsistent inventory batch relationship.",
    );
  }
}

export const getAllStockMovements = async (
  data: StockMovementQueryInput,
  corporationId: string,
  userId: string,
) => {
  if (data.startDate && data.endDate && data.startDate > data.endDate) {
    throw new Error("Start date cannot be after end date.");
  }

  const access = await getMovementAccess(userId, corporationId, data.branchId);

  const where = {
    corporationId,
    ...(access.branchId ? { branchId: access.branchId } : {}),
    ...(data.medicineId ? { medicineId: data.medicineId } : {}),
    ...(data.type ? { type: data.type } : {}),

    branch: { corporationId },
    medicine: { corporationId },

    OR: [{ batchId: null }, { batch: { is: { corporationId } } }],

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

  for (const movement of movements) {
    assertMovementBatchConsistency(movement, corporationId);
  }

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
      corporationId,
      branch: { corporationId },
      medicine: { corporationId },
      OR: [{ batchId: null }, { batch: { is: { corporationId } } }],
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

  assertMovementBatchConsistency(movement, corporationId);

  const access = await getMovementAccess(
    userId,
    corporationId,
    movement.branchId,
  );

  if (access.branchId && access.branchId !== movement.branchId) {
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
