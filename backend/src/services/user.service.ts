import prisma from "../config/prisma";
import bcrypt from "bcryptjs";
import {
  CreateUserInput,
  UpdateUserInput,
  AssignRoleInput,
} from "../schemas/user.schema";
import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";

const ALLOWED_ROLES = [
  "HQ_ADMIN",
  "BRANCH_MANAGER",
  "PHARMACIST",
  "CASHIER",
  "INVENTORY_MANAGER",
];

const userSelect = {
  id: true,
  name: true,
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
} satisfies Prisma.UserSelect;

// Create a staff user, Better Auth credential account, and role.
export const createUser = async (
  data: CreateUserInput,
  corporationId: string,
) => {
  // 1. Validate the corporation from the authenticated session.
  const corporation = await prisma.corporation.findUnique({
    where: { id: corporationId },
  });

  if (!corporation) {
    throw new Error("Corporation not found");
  }

  // 2. Validate the selected role.
  const role = await prisma.role.findUnique({
    where: { id: data.roleId },
  });

  if (!role || !ALLOWED_ROLES.includes(role.name)) {
    throw new Error("Invalid staff role");
  }

  const roleDefinition = await prisma.organizationRoleDefinition.findUnique({
    where: {
      organizationId_name: {
        organizationId: corporationId,
        name: role.name,
      },
    },
  });

  if (!roleDefinition) {
    throw new Error("Role definition not found in this organization");
  }

  // 3. Non-HQ staff must be assigned to a branch.
  if (role.name !== "HQ_ADMIN" && !data.branchId) {
    throw new Error("A branch is required for this role");
  }

  // 4. Validate the branch belongs to this corporation.
  if (data.branchId) {
    const branch = await prisma.branch.findUnique({
      where: { id: data.branchId },
    });

    if (!branch) {
      throw new Error("Branch not found");
    }

    if (branch.corporationId !== corporationId) {
      throw new Error("This branch does not belong to your corporation");
    }

    if (!branch.isActive) {
      throw new Error("Cannot assign a user to an inactive branch");
    }
  }

  // 5. Hash the password for Better Auth's credential Account.
  const hashedPassword = await bcrypt.hash(data.password, 12);

  // 6. Create User, Account, and UserRole atomically.
  return await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: `${data.firstName} ${data.lastName}`.trim(),
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        emailVerified: false,
        phone: data.phone ?? null,
        corporationId,
        branchId: data.branchId ?? null,
      },
    });

    // Better Auth stores email/password credentials in Account.
    await tx.account.create({
      data: {
        accountId: user.id,
        providerId: "credential",
        userId: user.id,
        password: hashedPassword,
      },
    });

    await tx.userRole.create({
      data: {
        userId: user.id,
        roleId: data.roleId,
      },
    });

    const member = await tx.member.create({
      data: {
        id: randomUUID(),
        organizationId: corporationId,
        userId: user.id,
        role: role.name,
        branchId: data.branchId ?? null,
        createdAt: new Date(),
      },
    });

    // Create the organization-scoped role assignment.
    await tx.memberRole.create({
      data: {
        id: randomUUID(),
        memberId: member.id,
        role: role.name,
        roleDefinitionId: roleDefinition.id,
      },
    });

    return await tx.user.findUniqueOrThrow({
      where: { id: user.id },
      select: userSelect,
    });
  });
};

// Get all users
export const getAllUsers = async (corporationId: string) => {
  return await prisma.user.findMany({
    where: { corporationId },
    select: userSelect,
    orderBy: {
      createdAt: "desc",
    },
  });
};

// Get one user by ID
export const getUserById = async (id: string, corporationId: string) => {
  const user = await prisma.user.findUnique({
    where: { id, corporationId },
    select: userSelect,
  });

  if (!user) {
    throw new Error("User not found");
  }

  return user;
};

// Update user information
export const updateUser = async (
  id: string,
  data: UpdateUserInput,
  corporationId: string,
) => {
  const existingUser = await prisma.user.findUnique({
    where: { id, corporationId },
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

  return await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: {
        ...(data.firstName !== undefined && { firstName: data.firstName }),
        ...(data.lastName !== undefined && { lastName: data.lastName }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.branchId !== undefined && { branchId: data.branchId }),
        ...(data.status !== undefined && { status: data.status }),
      },
    });

    if (data.branchId !== undefined) {
      await tx.member.updateMany({
        where: {
          organizationId: corporationId,
          userId: id,
        },
        data: {
          branchId: data.branchId,
        },
      });
    }

    return tx.user.findUniqueOrThrow({
      where: { id },
      select: userSelect,
    });
  });
};

// Assign a role to a user
export const assignRole = async (
  userId: string,
  data: AssignRoleInput,
  corporationId: string,
) => {
  const user = await prisma.user.findUnique({
    where: { id: userId, corporationId },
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

  const roleDefinition = await prisma.organizationRoleDefinition.findUnique({
    where: {
      organizationId_name: {
        organizationId: corporationId,
        name: role.name,
      },
    },
  });

  if (!roleDefinition) {
    throw new Error("Role definition not found in this organization");
  }

  if (role.name !== "HQ_ADMIN" && !user.branchId) {
    throw new Error("A branch is required for this role");
  }

  const membership = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId: corporationId,
        userId,
      },
    },
  });

  if (!membership) {
    throw new Error("User is not a member of this organization");
  }

  await prisma.$transaction(async (tx) => {
    // Preserve the legacy assignment for compatibility.
    await tx.userRole.upsert({
      where: {
        userId_roleId: {
          userId,
          roleId: data.roleId,
        },
      },
      update: {},
      create: {
        userId,
        roleId: data.roleId,
      },
    });

    // Create the organization-scoped assignment.
    await tx.memberRole.upsert({
      where: {
        memberId_role: {
          memberId: membership.id,
          role: role.name,
        },
      },
      update: {
        roleDefinitionId: roleDefinition.id,
      },
      create: {
        id: randomUUID(),
        memberId: membership.id,
        role: role.name,
        roleDefinitionId: roleDefinition.id,
      },
    });
  });

  return await getUserById(userId, corporationId);
};
