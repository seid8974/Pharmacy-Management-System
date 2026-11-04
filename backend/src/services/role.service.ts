

import prisma from "../config/prisma";

// Get all roles with their permissions
export const getAllRoles = async () => {
  return await prisma.role.findMany({
    include: {
      permissions: {
        include: {
          permission: true,
        },
      },
    },
    orderBy: {
      name: "asc",
    },
  });
};

// Get one role by ID
export const getRoleById = async (id: string) => {
  const role = await prisma.role.findUnique({
    where: { id },
    include: {
      permissions: {
        include: {
          permission: true,
        },
      },
      userRoles: {
        select: {
          userId: true,
        },
      },
    },
  });

  if (!role) {
    throw new Error("Role not found");
  }

  return role;
};

// Get all available permissions
export const getAllPermissions = async () => {
  return await prisma.permission.findMany({
    orderBy: {
      name: "asc",
    },
  });
};
