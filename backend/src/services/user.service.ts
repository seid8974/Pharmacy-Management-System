import prisma from "../config/prisma";
import bcrypt from "bcryptjs";
import {
  CreateUserInput,
  UpdateUserInput,
  AssignRoleInput,
} from "../schemas/user.schema";

const ALLOWED_ROLES = [
  "HQ_ADMIN",
  "BRANCH_MANAGER",
  "PHARMACIST",
  "CASHIER",
  "INVENTORY_MANAGER",
];

// create a new user and assign a role
export const createUser = async (data: CreateUserInput) => {
  // 1. Check whether the corporation exists
  const corporation = await prisma.corporation.findUnique({
    where: { id: data.corporationId },
  });

  if (!corporation) {
    throw new Error("Corporation not found");
  }

  // 2. Check whether the selected role exists
  const role = await prisma.role.findUnique({
    where: { id: data.roleId },
  });

  if (!role || !ALLOWED_ROLES.includes(role.name)) {
    throw new Error("Invalid staff role");
  }

  // 3. Branch managers and other branch staff must have a branch
  if (role.name !== "HQ_ADMIN" && !data.branchId) {
    throw new Error("A branch is required for this role");
  }

  // 4. If a branch is provided, validate it
  if (data.branchId) {
    const branch = await prisma.branch.findUnique({
      where: { id: data.branchId },
    });

    if (!branch) {
      throw new Error("Branch not found");
    }

    if (branch.corporationId !== data.corporationId) {
      throw new Error(
        "This branch does not belong to the selected corporation",
      );
    }

    if (!branch.isActive) {
      throw new Error("Cannot assign a user to an inactive branch");
    }
  }

  // 5. Hash the password before saving
  const hashedPassword = await bcrypt.hash(data.password, 12);

  // 6. Create the user and assign the selected role
  const user = await prisma.user.create({
    data: {
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
      password: hashedPassword,
      phone: data.phone ?? null,
      corporationId: data.corporationId,
      branchId: data.branchId ?? null,

      userRoles: {
        create: {
          roleId: data.roleId,
        },
      },
    },

    // Never return the password or password hash
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      status: true,
      corporationId: true,
      branchId: true,
      createdAt: true,
      updatedAt: true,

      userRoles: {
        select: {
          role: {
            select: {
              id: true,
              name: true,
              description: true,
            },
          },
        },
      },
    },
  });

  return user;
};

// Get all users
export const getAllUsers = async () => {
  return await prisma.user.findMany({
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      status: true,
      corporationId: true,
      branchId: true,
      createdAt: true,
      updatedAt: true,
      userRoles: {
        select: {
          role: {
            select: {
              id: true,
              name: true,
              description: true,
            },
          },
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
};

// Get one user by ID
export const getUserById = async (id: string) => {
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      status: true,
      corporationId: true,
      branchId: true,
      createdAt: true,
      updatedAt: true,
      userRoles: {
        select: {
          role: {
            select: {
              id: true,
              name: true,
              description: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    throw new Error("User not found");
  }

  return user;
};

// Update user information
export const updateUser = async (id: string, data: UpdateUserInput) => {
  const existingUser = await prisma.user.findUnique({
    where: { id },
    include: {
      userRoles: {
        include: {
          role: true,
        },
      },
    },
  });

  if (!existingUser) {
    throw new Error("User not found");
  }

  // Validate the new branch if one is provided
  if (data.branchId) {
    const branch = await prisma.branch.findUnique({
      where: { id: data.branchId },
    });

    if (!branch) {
      throw new Error("Branch not found");
    }

    if (branch.corporationId !== existingUser.corporationId) {
      throw new Error("Branch does not belong to this corporation");
    }

    if (!branch.isActive) {
      throw new Error("Cannot assign user to an inactive branch");
    }
  }

  // Prevent removing the branch from non-HQ users
  if (data.branchId === null) {
    const isHQAdmin = existingUser.userRoles.some(
      (userRole) => userRole.role.name === "HQ_ADMIN",
    );

    if (!isHQAdmin) {
      throw new Error("Only HQ administrators can have no branch");
    }
  }

  return await prisma.user.update({
    where: { id },
    data: {
      ...(data.firstName !== undefined && { firstName: data.firstName }),
      ...(data.lastName !== undefined && { lastName: data.lastName }),
      ...(data.phone !== undefined && { phone: data.phone }),
      ...(data.branchId !== undefined && { branchId: data.branchId }),
      ...(data.status !== undefined && { status: data.status }),
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      status: true,
      corporationId: true,
      branchId: true,
      createdAt: true,
      updatedAt: true,
      userRoles: {
        select: {
          role: {
            select: {
              id: true,
              name: true,
              description: true,
            },
          },
        },
      },
    },
  });
};

// Assign a role to a user
export const assignRole = async (userId: string, data: AssignRoleInput) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      userRoles: {
        include: {
          role: true,
        },
      },
    },
  });

  if (!user) {
    throw new Error("User not found");
  }

  const role = await prisma.role.findUnique({
    where: { id: data.roleId },
  });

  if (!role || !ALLOWED_ROLES.includes(role.name)) {
    throw new Error("Invalid staff role");
  }

  if (role.name !== "HQ_ADMIN" && !user.branchId) {
    throw new Error("A branch is required for this role");
  }

  // Avoid assigning the same role twice
  const existingAssignment = await prisma.userRole.findUnique({
    where: {
      userId_roleId: {
        userId,
        roleId: data.roleId,
      },
    },
  });

  if (!existingAssignment) {
    await prisma.userRole.create({
      data: {
        userId,
        roleId: data.roleId,
      },
    });
  }

  return await getUserById(userId);
};
