import prisma from "../config/prisma";

export type EffectiveMembershipPermissions = {
  primaryRole: string;
  additionalRoles: string[];
  permissions: string[];
  assignedBranch: { id: string; name: string } | null;
  hasValidRoles: boolean;
};

/** Resolves the same persisted role-permission union used by API authorization. */
export async function getEffectiveMembershipPermissions(
  organizationId: string,
  userId: string,
): Promise<EffectiveMembershipPermissions | null> {
  const membership = await prisma.member.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    include: {
      branch: { select: { id: true, name: true } },
      memberRoles: {
        where: { roleDefinition: { organizationId } },
        select: {
          roleDefinitionId: true,
          roleDefinition: { select: { name: true } },
        },
      },
    },
  });

  if (!membership) return null;

  const primaryRole = await prisma.organizationRoleDefinition.findFirst({
    where: { organizationId, name: membership.role },
    select: { id: true },
  });
  const roleDefinitionIds = [
    ...new Set([
      ...(primaryRole ? [primaryRole.id] : []),
      ...membership.memberRoles.map((role) => role.roleDefinitionId),
    ]),
  ];
  const permissions = roleDefinitionIds.length
    ? await prisma.organizationRole.findMany({
        where: {
          organizationId,
          roleDefinitionId: { in: roleDefinitionIds },
          roleDefinition: { organizationId },
        },
        select: { permission: true },
      })
    : [];

  return {
    primaryRole: membership.role,
    additionalRoles: [...new Set(membership.memberRoles.map((role) => role.roleDefinition.name))],
    permissions: [...new Set(permissions.map((item) => item.permission))].sort(),
    assignedBranch: membership.branch
      ? { id: membership.branch.id, name: membership.branch.name }
      : null,
    hasValidRoles: roleDefinitionIds.length > 0,
  };
}
