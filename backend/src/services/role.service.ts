import { randomUUID } from "crypto";
import prisma from "../config/prisma";

const validatePermissions = async (
  permissionNames: string[],
) => {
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

export const getRoleById = async (
  organizationId: string,
  roleId: string,
) => {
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
      where: { roleDefinitionId: roleId },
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
  data: {
    name: string;
    description?: string | null;
    permissions: string[];
  },
) => {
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

    return {
      id: role.id,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      permissions,
    };
  });
};

export const updateRole = async (
  organizationId: string,
  roleId: string,
  data: {
    name?: string;
    description?: string | null;
    permissions?: string[];
  },
) => {
  const existing = await prisma.organizationRoleDefinition.findFirst({
    where: { id: roleId, organizationId },
  });

  if (!existing) throw new Error("Role not found");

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

    if (duplicate) throw new Error("A role with this name already exists");
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.organizationRoleDefinition.update({
      where: { id: roleId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
      },
    });

    // Keep the role name synchronized wherever this role is referenced.
    if (data.name && data.name !== existing.name) {
      await tx.organizationRole.updateMany({
        where: { roleDefinitionId: roleId },
        data: { role: data.name },
      });

      await tx.memberRole.updateMany({
        where: { roleDefinitionId: roleId },
        data: { role: data.name },
      });

      await tx.member.updateMany({
        where: { organizationId, role: existing.name },
        data: { role: data.name },
      });
    }

    if (permissions !== undefined) {
      await tx.organizationRole.deleteMany({
        where: { roleDefinitionId: roleId },
      });

      if (permissions.length > 0) {
        await tx.organizationRole.createMany({
          data: permissions.map((permission) => ({
            id: randomUUID(),
            organizationId,
            role: updated.name,
            permission,
            roleDefinitionId: roleId,
          })),
        });
      }
    }

    return {
      id: updated.id,
      name: updated.name,
      description: updated.description,
      isSystem: updated.isSystem,
      permissions:
        permissions ??
        (
          await tx.organizationRole.findMany({
            where: { roleDefinitionId: roleId },
            select: { permission: true },
            orderBy: { permission: "asc" },
          })
        ).map((item) => item.permission),
    };
  });
};

export const deleteRole = async (
  organizationId: string,
  roleId: string,
) => {
  const role = await prisma.organizationRoleDefinition.findFirst({
    where: { id: roleId, organizationId },
  });

  if (!role) throw new Error("Role not found");
  if (role.isSystem) throw new Error("System roles cannot be deleted");

  const [assignedMemberRoles, primaryRoleMembers] = await Promise.all([
    prisma.memberRole.count({
      where: { roleDefinitionId: roleId },
    }),
    prisma.member.count({
      where: { organizationId, role: role.name },
    }),
  ]);

  if (assignedMemberRoles > 0 || primaryRoleMembers > 0) {
    throw new Error("Cannot delete a role that is assigned to staff");
  }

  await prisma.organizationRoleDefinition.delete({
    where: { id: roleId },
  });

  return { id: roleId, message: "Role deleted successfully" };
};