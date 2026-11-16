
import prisma from "../config/prisma";

const PREDEFINED_ROLES = [
  "HQ_ADMIN",
  "BRANCH_MANAGER",
  "PHARMACIST",
  "CASHIER",
  "INVENTORY_MANAGER",
];

// Get roles belonging to the active organization
export const getAllRoles = async (organizationId: string) => {
  const [permissionRows, memberRoles, members] = await Promise.all([
    prisma.organizationRole.findMany({
      where: { organizationId },
      select: {
        role: true,
        permission: true,
      },
      orderBy: { role: "asc" },
    }),

    prisma.memberRole.findMany({
      where: {
        member: { organizationId },
      },
      select: { role: true },
    }),

    prisma.member.findMany({
      where: { organizationId },
      select: { role: true },
    }),
  ]);

  const roles = new Map<string, Set<string>>();

  const addRole = (name: string) => {
    if (!roles.has(name)) {
      roles.set(name, new Set<string>());
    }
  };

  // Add organization-specific permissions
  for (const row of permissionRows) {
    addRole(row.role);
    roles.get(row.role)!.add(row.permission);
  }

  // Also include roles currently assigned to members
  for (const item of memberRoles) {
    addRole(item.role);
  }

  for (const member of members) {
    addRole(member.role);
  }

  return Array.from(roles.entries())
    .map(([name, permissions]) => ({
      name,
      permissions: Array.from(permissions).sort(),
      isCustom: !PREDEFINED_ROLES.includes(name),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
};

// Get one role within the active organization
// Accepts either a role name or a legacy global Role ID.
export const getRoleById = async (
  organizationId: string,
  identifier: string,
) => {
  const legacyRole = await prisma.role.findUnique({
    where: { id: identifier },
    select: { name: true },
  });

  const roleName = legacyRole?.name ?? identifier;

  const [permissionRows, assignedRole, member] = await Promise.all([
    prisma.organizationRole.findMany({
      where: {
        organizationId,
        role: roleName,
      },
      select: { permission: true },
      orderBy: { permission: "asc" },
    }),

    prisma.memberRole.findFirst({
      where: {
        role: roleName,
        member: { organizationId },
      },
      select: { id: true },
    }),

    prisma.member.findFirst({
      where: {
        organizationId,
        role: roleName,
      },
      select: { id: true },
    }),
  ]);

  if (!permissionRows.length && !assignedRole && !member) {
    throw new Error("Role not found");
  }

  return {
    name: roleName,
    permissions: permissionRows.map((item) => item.permission),
    isCustom: !PREDEFINED_ROLES.includes(roleName),
  };
};

// Get the available permission catalog
export const getAllPermissions = async () => {
  return prisma.permission.findMany({
    orderBy: { name: "asc" },
  });
};
