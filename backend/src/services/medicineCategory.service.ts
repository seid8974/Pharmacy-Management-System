import prisma from "../config/prisma";
import {
  CreateMedicineCategoryInput,
  UpdateMedicineCategoryInput,
} from "../schemas/medicineCategory.schema";

// Create category inside the authenticated user's corporation
export const createCategory = async (
  data: CreateMedicineCategoryInput,
  corporationId: string,
) => {
  return await prisma.medicineCategory.create({
    data: {
      name: data.name ?? null,
      description: data.description ?? null,
      corporationId,
    },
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
) => {
  const category = await prisma.medicineCategory.findUnique({
    where: { id, corporationId },
  });

  if (!category) {
    throw new Error("Medicine category not found");
  }

  return await prisma.medicineCategory.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
    },
  });
};

// Delete category
export const deleteCategory = async (id: string, corporationId: string) => {
  const category = await prisma.medicineCategory.findUnique({
    where: { id, corporationId },
    include: {
      _count: {
        select: {
          medicines: true,
        },
      },
    },
  });

  if (!category) {
    throw new Error("Medicine category not found");
  }

  if (category._count.medicines > 0) {
    throw new Error("Cannot delete category because it contains medicines");
  }

  return await prisma.medicineCategory.delete({
    where: { id },
  });
};
