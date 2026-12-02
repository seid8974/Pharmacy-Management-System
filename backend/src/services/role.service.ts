import { randomUUID } from "crypto";
import prisma from "../config/prisma";
import {
  enqueueAuditOutbox,
  type AuditOutboxEvent,
} from "./audit-outbox.service";

const validatePermissions = async (permissionNames: string[]) => {
  const uniqueNames = [...new Set(permissionNames)];

  if (uniqueNames.length === 0) return uniqueNames;

  const existing = await prisma.permission.findMany({
    where: { name: { in: uniqueNames } },
    select: { name: true },
  });

  const existingNames = new Set(existing.map((item) => item.name));
  const invalid = uniqueNames.filter((name) => !existingNames.has(name));

  if (invalid.length > 0) {
    throw new Error(`Invalid permissions: ${invalid.join(", ")}`);
  }

  return uniqueNames;
};

const assertHQAdmin = async (organizationId: string, userId: string) => {
  const membership = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId,
        userId,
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

  if (!membership) {
    throw new Error("You are not a member of this organization");
  }

  const isHQAdmin =
    membership.role === "HQ_ADMIN" ||
    membership.memberRoles.some(
      (item) => item.roleDefinition.name === "HQ_ADMIN",
    );

  if (!isHQAdmin) {
    throw new Error("Only HQ administrators can manage organization roles");
  }
};

export const getAllRoles = async (organizationId: string) => {
  const roles = await prisma.organizationRoleDefinition.findMany({
    where: { organizationId },
    orderBy: { name: "asc" },
  });

  const permissionRows = await prisma.organizationRole.findMany({
    where: { organizationId },
    select: {
      roleDefinitionId: true,
      permission: true,
    },
    orderBy: { permission: "asc" },
  });

  const memberRoles = await prisma.memberRole.findMany({
    where: { member: { organizationId } },
    select: { roleDefinitionId: true },
  });

  return roles.map((role) => ({
    id: role.id,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    permissions: permissionRows
      .filter((item) => item.roleDefinitionId === role.id)
      .map((item) => item.permission),
    assignedMembers: memberRoles.filter(
      (item) => item.roleDefinitionId === role.id,
    ).length,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  }));
};

export const getRoleById = async (organizationId: string, roleId: string) => {
  const role = await prisma.organizationRoleDefinition.findFirst({
    where: { id: roleId, organizationId },
  });

  if (!role) throw new Error("Role not found");

  const [permissions, assignedMembers] = await Promise.all([
    prisma.organizationRole.findMany({
      where: { organizationId, roleDefinitionId: roleId },
      select: { permission: true },
      orderBy: { permission: "asc" },
    }),
    prisma.memberRole.count({
      where: {
        roleDefinitionId: roleId,
        member: { organizationId },
      },
    }),
  ]);

  return {
    id: role.id,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    permissions: permissions.map((item) => item.permission),
    assignedMembers,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  };
};

export const getAllPermissions = async () => {
  return prisma.permission.findMany({
    orderBy: { name: "asc" },
  });
};

export const createRole = async (
  organizationId: string,
  actorUserId: string,
  data: {
    name: string;
    description?: string | null;
    permissions: string[];
  },
  auditEvent: AuditOutboxEvent,
) => {
  await assertHQAdmin(organizationId, actorUserId);
  const permissions = await validatePermissions(data.permissions);

  const existing = await prisma.organizationRoleDefinition.findUnique({
    where: {
      organizationId_name: {
        organizationId,
        name: data.name,
      },
    },
  });

  if (existing) throw new Error("A role with this name already exists");

  return prisma.$transaction(async (tx) => {
    const role = await tx.organizationRoleDefinition.create({
      data: {
        id: randomUUID(),
        organizationId,
        name: data.name,
        description: data.description ?? null,
        isSystem: false,
      },
    });

    if (permissions.length > 0) {
      await tx.organizationRole.createMany({
        data: permissions.map((permission) => ({
          id: randomUUID(),
          organizationId,
          role: role.name,
          permission,
          roleDefinitionId: role.id,
        })),
      });
    }

    const createdRole = {
      id: role.id,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      permissions,
    };

    await enqueueAuditOutbox(auditEvent, tx, createdRole.id);

    return createdRole;
  });
};

export const updateRole = async (
  organizationId: string,
  roleId: string,
  actorUserId: string,
  data: {
    name?: string;
    description?: string | null;
    permissions?: string[];
  },
  auditEvent: AuditOutboxEvent,
) => {
  await assertHQAdmin(organizationId, actorUserId);
  const existing = await prisma.organizationRoleDefinition.findFirst({
    where: { id: roleId, organizationId },
  });

  if (!existing) {
    throw new Error("Role not found");
  }

  const permissions =
    data.permissions !== undefined
      ? await validatePermissions(data.permissions)
      : undefined;

  if (data.name && data.name !== existing.name) {
    if (existing.isSystem) {
      throw new Error("System role names cannot be changed");
    }

    const duplicate = await prisma.organizationRoleDefinition.findUnique({
      where: {
        organizationId_name: {
          organizationId,
          name: data.name,
        },
      },
    });

    if (duplicate) {
      throw new Error("A role with this name already exists");
    }
  }

  return prisma.$transaction(async (tx) => {
    const updateResult = await tx.organizationRoleDefinition.updateMany({
      where: {
        id: roleId,
        organizationId,
      },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
      },
    });

    if (updateResult.count !== 1) {
      throw new Error("Role not found");
    }

    const updatedRole = await tx.organizationRoleDefinition.findFirstOrThrow({
      where: {
        id: roleId,
        organizationId,
      },
    });

    // Synchronize the duplicated role name.
    if (data.name && data.name !== existing.name) {
      await tx.organizationRole.updateMany({
        where: {
          roleDefinitionId: roleId,
          organizationId,
        },
        data: {
          role: updatedRole.name,
        },
      });

      await tx.memberRole.updateMany({
        where: {
          roleDefinitionId: roleId,
          member: {
            organizationId,
          },
        },
        data: {
          role: updatedRole.name,
        },
      });

      // Update primary role names for members in this organization.
      await tx.member.updateMany({
        where: {
          organizationId,
          role: existing.name,
        },
        data: {
          role: updatedRole.name,
        },
      });
    }

    // Replace permissions if supplied.
    if (permissions !== undefined) {
      await tx.organizationRole.deleteMany({
        where: {
          roleDefinitionId: roleId,
          organizationId,
        },
      });

      if (permissions.length > 0) {
        await tx.organizationRole.createMany({
          data: permissions.map((permission) => ({
            id: randomUUID(),
            organizationId,
            role: updatedRole.name,
            permission,
            roleDefinitionId: roleId,
          })),
        });
      }
    }

    const finalPermissions =
      permissions ??
      (
        await tx.organizationRole.findMany({
          where: {
            roleDefinitionId: roleId,
            organizationId,
          },
          select: {
            permission: true,
          },
          orderBy: {
            permission: "asc",
          },
        })
      ).map((item) => item.permission);

    const finalRole = {
      id: updatedRole.id,
      name: updatedRole.name,
      description: updatedRole.description,
      isSystem: updatedRole.isSystem,
      permissions: finalPermissions,
    };

    await enqueueAuditOutbox(auditEvent, tx, finalRole.id);

    return finalRole;
  });
};

export const deleteRole = async (
  organizationId: string,
  roleId: string,
  actorUserId: string,
  auditEvent: AuditOutboxEvent,
) => {
  await assertHQAdmin(organizationId, actorUserId);
  return prisma.$transaction(async (tx) => {
    const role = await tx.organizationRoleDefinition.findFirst({
      where: { id: roleId, organizationId },
    });

    if (!role) throw new Error("Role not found");
    if (role.isSystem) throw new Error("System roles cannot be deleted");

    const [assignedMemberRoles, primaryRoleMembers] = await Promise.all([
      tx.memberRole.count({
        where: { roleDefinitionId: roleId, member: { organizationId } },
      }),
      tx.member.count({
        where: { organizationId, role: role.name },
      }),
    ]);

    if (assignedMemberRoles > 0 || primaryRoleMembers > 0) {
      throw new Error("Cannot delete a role that is assigned to staff");
    }

    await tx.organizationRoleDefinition.delete({
      where: {
        id_organizationId: {
          id: roleId,
          organizationId,
        },
      },
    });

    await enqueueAuditOutbox(auditEvent, tx, roleId);

    return { id: roleId, message: "Role deleted successfully" };
  });
};
