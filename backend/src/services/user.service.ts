import prisma from "../config/prisma";
import bcrypt from "bcryptjs";
import {
  CreateUserInput,
  UpdateUserInput,
  AssignRoleInput,
} from "../schemas/user.schema";
import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

// const ALLOWED_ROLES = [
//   "HQ_ADMIN",
//   "BRANCH_MANAGER",
//   "PHARMACIST",
//   "CASHIER",
//   "INVENTORY_MANAGER",
// ];

const userSelect = (organizationId: string) =>
  ({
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

    // New organization membership roles (source of truth)
    members: {
      where: {
        organizationId,
      },
      select: {
        id: true,
        organizationId: true,
        branchId: true,
        role: true,
        memberRoles: {
          select: {
            role: true,
            roleDefinition: {
              select: {
                id: true,
                name: true,
                description: true,
                isSystem: true,
              },
            },
          },
        },
      },
    },

    // Legacy roles - retained temporarily for compatibility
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
  }) satisfies Prisma.UserSelect;

const getActorScope = async (actorUserId: string, organizationId: string) => {
  const member = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId,
        userId: actorUserId,
      },
    },
    include: {
      memberRoles: {
        where: {
          roleDefinition: { organizationId },
        },
        select: {
          roleDefinition: {
            select: { name: true },
          },
        },
      },
      branch: {
        select: {
          corporationId: true,
          isActive: true,
        },
      },
    },
  });

  if (!member) {
    throw new Error("You are not a member of this organization");
  }

  const isHQAdmin =
    member.role === "HQ_ADMIN" ||
    member.memberRoles.some((item) => item.roleDefinition.name === "HQ_ADMIN");

  if (member.branchId) {
    if (!member.branch || member.branch.corporationId !== organizationId) {
      throw new Error("Invalid branch assignment");
    }

    if (!member.branch.isActive && !isHQAdmin) {
      throw new Error("Your assigned branch is inactive");
    }
  }

  if (!isHQAdmin && !member.branchId) {
    throw new Error("Your account is not assigned to a branch");
  }

  return {
    isHQAdmin,
    branchId: member.branchId,
  };
};

const assertTargetAccess = async (
  targetUserId: string,
  organizationId: string,
  actorScope: { isHQAdmin: boolean; branchId: string | null },
) => {
  const target = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId,
        userId: targetUserId,
      },
    },
    include: {
      memberRoles: {
        where: {
          roleDefinition: { organizationId },
        },
        select: {
          roleDefinition: {
            select: { name: true },
          },
        },
      },
    },
  });

  if (!target) {
    throw new Error("User not found");
  }

  const isTargetHQAdmin =
    target.role === "HQ_ADMIN" ||
    target.memberRoles.some((item) => item.roleDefinition.name === "HQ_ADMIN");

  if (
    !actorScope.isHQAdmin &&
    (isTargetHQAdmin || target.branchId !== actorScope.branchId)
  ) {
    throw new Error("User not found");
  }

  return {
    ...target,
    isHQAdmin: isTargetHQAdmin,
  };
};

const getRolePermissions = async (
  organizationId: string,
  roleDefinitionIds: string[],
) => {
  if (roleDefinitionIds.length === 0) {
    return new Set<string>();
  }

  const permissions = await prisma.organizationRole.findMany({
    where: {
      organizationId,
      roleDefinitionId: { in: roleDefinitionIds },
      roleDefinition: { organizationId },
    },
    select: { permission: true },
  });

  return new Set(permissions.map((item) => item.permission));
};

// Create a staff user, Better Auth credential account, and role.
export const createUser = async (
  data: CreateUserInput,
  corporationId: string,
  actorUserId: string,
  auditEvent: AuditOutboxEvent,
) => {
  const actorScope = await getActorScope(actorUserId, corporationId);
  // 1. Validate the corporation from the authenticated session.
  const corporation = await prisma.corporation.findUnique({
    where: { id: corporationId },
  });

  if (!corporation) {
    throw new Error("Corporation not found");
  }

  // 2. Validate the selected role.
  const role = await prisma.organizationRoleDefinition.findFirst({
    where: {
      id: data.roleId,
      organizationId: corporationId,
    },
  });

  if (!role) {
    throw new Error("Role not found in this organization");
  }

  if (!actorScope.isHQAdmin) {
    if (role.name === "HQ_ADMIN") {
      throw new Error("Only HQ administrators can create HQ administrators");
    }

    if (data.branchId !== actorScope.branchId) {
      throw new Error("You can only create users in your own branch");
    }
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

  if (!actorScope.isHQAdmin) {
    const actorMembership = await prisma.member.findUnique({
      where: {
        organizationId_userId: {
          organizationId: corporationId,
          userId: actorUserId,
        },
      },
      include: {
        memberRoles: {
          where: {
            roleDefinition: { organizationId: corporationId },
          },
          select: { roleDefinitionId: true },
        },
      },
    });

    if (!actorMembership) {
      throw new Error("You are not a member of this organization");
    }

    const primaryRole = await prisma.organizationRoleDefinition.findFirst({
      where: {
        organizationId: corporationId,
        name: actorMembership.role,
      },
      select: { id: true },
    });

    const actorRoleDefinitionIds = [
      ...new Set([
        ...(primaryRole ? [primaryRole.id] : []),
        ...actorMembership.memberRoles.map(
          (item) => item.roleDefinitionId,
        ),
      ]),
    ];

    const actorPermissions = await getRolePermissions(
      corporationId,
      actorRoleDefinitionIds,
    );
    const requestedRolePermissions = await getRolePermissions(
      corporationId,
      [roleDefinition.id],
    );

    if (
      [...requestedRolePermissions].some(
        (permission) => !actorPermissions.has(permission),
      )
    ) {
      throw new Error(
        "You cannot assign a role with permissions you do not have",
      );
    }
  }

  // 3. Non-HQ staff must be assigned to a branch.
  if (role.name !== "HQ_ADMIN" && !data.branchId) {
    throw new Error("A branch is required for this role");
  }

  // 4. Validate the branch belongs to this corporation.
  if (data.branchId) {
    const branch = await prisma.branch.findFirst({
      where: {
        id: data.branchId,
        corporationId,
      },
    });

    if (!branch) {
      throw new Error("Branch not found");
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

    // Maintain the legacy UserRole record only for predefined roles.
    const legacyRole = await tx.role.findFirst({
      where: { name: role.name },
    });

    if (legacyRole) {
      await tx.userRole.create({
        data: {
          userId: user.id,
          roleId: legacyRole.id,
        },
      });
    }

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
        organizationId: corporationId,
        role: roleDefinition.name,
        roleDefinitionId: roleDefinition.id,
      },
    });

    const createdUser = await tx.user.findUniqueOrThrow({
      where: {
        id_corporationId: {
          id: user.id,
          corporationId,
        },
      },
      select: userSelect(corporationId),
    });

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      createdUser.id,
      data.branchId,
    );

    return createdUser;
  });
};

// Get all users
export const getAllUsers = async (
  corporationId: string,
  actorUserId: string,
) => {
  const actorScope = await getActorScope(actorUserId, corporationId);

  return prisma.user.findMany({
    where: {
      members: {
        some: {
          organizationId: corporationId,
          ...(actorScope.isHQAdmin ? {} : { branchId: actorScope.branchId }),
        },
      },
      ...(!actorScope.isHQAdmin
        ? {
            NOT: {
              members: {
                some: {
                  organizationId: corporationId,
                  OR: [
                    { role: "HQ_ADMIN" },
                    {
                      memberRoles: {
                        some: {
                          roleDefinition: {
                            organizationId: corporationId,
                            name: "HQ_ADMIN",
                          },
                        },
                      },
                    },
                  ],
                },
              },
            },
          }
        : {}),
    },
    select: userSelect(corporationId),
    orderBy: { createdAt: "desc" },
  });
};

// Get one user by ID
export const getUserById = async (
  id: string,
  corporationId: string,
  actorUserId: string,
) => {
  const actorScope = await getActorScope(actorUserId, corporationId);

  await assertTargetAccess(id, corporationId, actorScope);

  const user = await prisma.user.findFirst({
    where: { id, corporationId },
    select: userSelect(corporationId),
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
  actorUserId: string,
  auditEvent: AuditOutboxEvent,
) => {
  const actorScope = await getActorScope(actorUserId, corporationId);
  const targetMembership = await assertTargetAccess(
    id,
    corporationId,
    actorScope,
  );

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
    const branch = await prisma.branch.findFirst({
      where: {
        id: data.branchId,
        corporationId,
      },
    });

    if (!branch) {
      throw new Error("Branch not found");
    }

    if (!branch.isActive) {
      throw new Error("Cannot assign user to an inactive branch");
    }
  }

  // Prevent removing the branch from non-HQ users
  if (!actorScope.isHQAdmin && data.branchId !== undefined) {
    if (data.branchId !== actorScope.branchId) {
      throw new Error("You can only keep users in your own branch");
    }
  }

  if (data.branchId === null && !targetMembership.isHQAdmin) {
    throw new Error("Only HQ administrators can have no branch");
  }

  return await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: {
        id_corporationId: {
          id,
          corporationId,
        },
      },
      data: {
        ...(data.firstName !== undefined && {
          firstName: data.firstName,
        }),
        ...(data.lastName !== undefined && {
          lastName: data.lastName,
        }),
        ...(data.firstName !== undefined || data.lastName !== undefined
          ? {
              name: `${data.firstName ?? existingUser.firstName} ${
                data.lastName ?? existingUser.lastName
              }`.trim(),
            }
          : {}),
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

    const updatedUser = await tx.user.findUniqueOrThrow({
      where: {
        id_corporationId: {
          id,
          corporationId,
        },
      },
      select: userSelect(corporationId),
    });

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      updatedUser.id,
      data.branchId !== undefined
        ? data.branchId
        : existingUser.branchId,
    );

    return updatedUser;
  });
};

// Assign a role to a user

export const assignRole = async (
  userId: string,
  data: AssignRoleInput,
  corporationId: string,
  actorUserId: string,
  auditEvent: AuditOutboxEvent,
) => {
  const actorScope = await getActorScope(actorUserId, corporationId);

  if (!actorScope.isHQAdmin) {
    throw new Error("Only HQ administrators can assign roles");
  }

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
          roleDefinition: { organizationId: corporationId },
        },
        select: {
          roleDefinition: {
            select: { name: true },
          },
        },
      },
    },
  });

  if (!membership) {
    throw new Error("User is not a member of this organization");
  }

  const role = await prisma.organizationRoleDefinition.findFirst({
    where: {
      id: data.roleId,
      organizationId: corporationId,
    },
  });

  if (!role) {
    throw new Error("Role not found in this organization");
  }

  if (role.name !== "HQ_ADMIN" && !membership.branchId) {
    throw new Error("A branch is required for this role");
  }

  await prisma.$transaction(async (tx) => {
    // Replace the primary role when PRIMARY is selected.
    if (data.assignmentType === "PRIMARY") {
      // Prevent an HQ administrator from removing their own
      // final HQ_ADMIN access.
      if (
        userId === actorUserId &&
        membership.role === "HQ_ADMIN" &&
        role.name !== "HQ_ADMIN"
      ) {
        const otherHQAdmin = await tx.member.findFirst({
          where: {
            organizationId: corporationId,
            userId: { not: actorUserId },
            OR: [
              { role: "HQ_ADMIN" },
              {
                memberRoles: {
                  some: {
                    roleDefinition: {
                      organizationId: corporationId,
                      name: "HQ_ADMIN",
                    },
                  },
                },
              },
            ],
          },
          select: { id: true },
        });

        if (!otherHQAdmin) {
          throw new Error(
            "You cannot remove your own final HQ administrator access",
          );
        }
      }

      await tx.member.update({
        where: {
          id_organizationId: {
            id: membership.id,
            organizationId: corporationId,
          },
        },
        data: { role: role.name },
      });

      // Remove previous additional assignments.
      // The new primary role is retained/recreated below.
      await tx.memberRole.deleteMany({
        where: {
          memberId: membership.id,
          organizationId: corporationId,
          roleDefinitionId: { not: role.id },
        },
      });
    }

    // ADDITIONAL adds a role without changing Member.role.
    // PRIMARY also ensures the new primary role is represented
    // in MemberRole, matching your existing createUser behavior.
    await tx.memberRole.upsert({
      where: {
        memberId_roleDefinitionId: {
          memberId: membership.id,
          roleDefinitionId: role.id,
        },
      },
      update: {
        role: role.name,
      },
      create: {
        id: randomUUID(),
        memberId: membership.id,
        organizationId: membership.organizationId,
        role: role.name,
        roleDefinitionId: role.id,
      },
    });

    // Maintain the legacy UserRole table during migration.
    const legacyRole = await tx.role.findFirst({
      where: { name: role.name },
    });

    if (data.assignmentType === "PRIMARY") {
      await tx.userRole.deleteMany({
        where: { userId },
      });
    }

    if (legacyRole) {
      await tx.userRole.upsert({
        where: {
          userId_roleId: {
            userId,
            roleId: legacyRole.id,
          },
        },
        update: {},
        create: {
          userId,
          roleId: legacyRole.id,
        },
      });
    }

    await enqueueAuditOutbox(
      auditEvent,
      tx,
      userId,
      membership.branchId ?? undefined,
    );
  });

  return getUserById(userId, corporationId, actorUserId);
};
