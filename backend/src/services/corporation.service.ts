
import prisma from "../config/prisma";

import {
  CreateCorporationInput,
  UpdateCorporationInput,
  CreateBranchInput,
  UpdateBranchInput,
} from "../schemas/corporation.schema";

// ==========================================
// CORPORATION SERVICES
// ==========================================

// Create a new corporation
export const createCorporation = async (
  data: CreateCorporationInput
) => {
  return await prisma.corporation.create({
    data: {
      name: data.name,
      email: data.email ?? null,
      phone: data.phone ?? null,
      address: data.address ?? null,
    },
  });
};

// Get all corporations
export const getAllCorporations = async () => {
  return await prisma.corporation.findMany({
    include: {
      branches: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
};

// Get corporation by ID
export const getCorporationById = async (
  id: string
) => {
  return await prisma.corporation.findUnique({
    where: { id },
    include: {
      branches: true,
      users: true,
    },
  });
};

// Update corporation
export const updateCorporation = async (
  id: string,
  data: UpdateCorporationInput
) => {
  return await prisma.corporation.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.email !== undefined && { email: data.email }),
      ...(data.phone !== undefined && { phone: data.phone }),
      ...(data.address !== undefined && { address: data.address }),
    },
  });
};

// Delete corporation
export const deleteCorporation = async (
  id: string
) => {
  return await prisma.corporation.delete({
    where: { id },
  });
};

// ==========================================
// BRANCH SERVICES
// ==========================================

// Create a branch
export const createBranch = async (
  data: CreateBranchInput
) => {
  return await prisma.branch.create({
    data: {
      name: data.name,
      code: data.code,
      address: data.address ?? null,
      phone: data.phone ?? null,
      corporationId: data.corporationId,
    },
  });
};

// Get all branches of a corporation
export const getBranchesByCorporation = async (
  corporationId: string
) => {
  return await prisma.branch.findMany({
    where: { corporationId },
    orderBy: {
      createdAt: "desc",
    },
  });
};

// Get branch by ID
export const getBranchById = async (
  id: string
) => {
  return await prisma.branch.findUnique({
    where: { id },
    include: {
      corporation: true,
    },
  });
};

// Update branch
export const updateBranch = async (
  id: string,
  data: UpdateBranchInput
) => {
  return await prisma.branch.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.code !== undefined && { code: data.code }),
      ...(data.address !== undefined && { address: data.address }),
      ...(data.phone !== undefined && { phone: data.phone }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
    },
  });
};

// Activate or deactivate a branch
export const updateBranchStatus = async (
  id: string,
  isActive: boolean
) => {
  return await prisma.branch.update({
    where: { id },
    data: { isActive },
  });
};
