import prisma from "../config/prisma";
import {
  CreateMedicineCategoryInput,
  UpdateMedicineCategoryInput,
} from "../schemas/medicineCategory.schema";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

// Create category inside the authenticated user's corporation
export const createCategory = async (
  data: CreateMedicineCategoryInput,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const category = await tx.medicineCategory.create({
      data: {
        name: data.name ?? null,
        description: data.description ?? null,
        corporationId,
      },
    });

    await enqueueAuditOutbox(auditEvent, tx, category.id);

    return category;
  });
};

//  Get all categories for a corporation
export const getAllCategories = async (corporationId: string) => {
  return await prisma.medicineCategory.findMany({
    where: {
      corporationId,
    },
    include: {
      _count: {
        select: {
          medicines: true,
        },
      },
    },
    orderBy: {
      name: "asc",
    },
  });
};

// Get categories by corporation
export const getCategoriesByCorporation = async (corporationId: string) => {
  return await prisma.medicineCategory.findMany({
    where: { corporationId },
    include: {
      _count: {
        select: {
          medicines: true,
        },
      },
    },
    orderBy: {
      name: "asc",
    },
  });
};

// Get one category
export const getCategoryById = async (id: string, corporationId: string) => {
  const category = await prisma.medicineCategory.findUnique({
    where: { id, corporationId },
    include: {
      medicines: true,
    },
  });

  if (!category) {
    throw new Error("Medicine category not found");
  }

  return category;
};

// Update category
export const updateCategory = async (
  id: string,
  corporationId: string,
  data: UpdateMedicineCategoryInput,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const result = await tx.medicineCategory.updateMany({
      where: {
        id,
        corporationId,
      },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.description !== undefined && {
          description: data.description,
        }),
      },
    });

    if (result.count === 0) {
      throw new Error("Medicine category not found");
    }

    const category = await tx.medicineCategory.findFirstOrThrow({
      where: { id, corporationId },
    });

    await enqueueAuditOutbox(auditEvent, tx, category.id);

    return category;
  });
};

// Delete category
export const deleteCategory = async (
  id: string,
  corporationId: string,
  auditEvent: AuditOutboxEvent,
) => {
  return prisma.$transaction(async (tx) => {
    const category = await tx.medicineCategory.findFirst({
      where: { id, corporationId },
      include: {
        _count: {
          select: { medicines: true },
        },
      },
    });

    if (!category) {
      throw new Error("Medicine category not found");
    }

    if (category._count.medicines > 0) {
      throw new Error("Cannot delete category because it contains medicines");
    }

    const result = await tx.medicineCategory.deleteMany({
      where: {
        id,
        corporationId,
      },
    });

    if (result.count === 0) {
      throw new Error("Medicine category not found");
    }

    await enqueueAuditOutbox(auditEvent, tx, category.id);

    return { message: "Medicine category deleted successfully" };
  });
};
