import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";

const prisma = new PrismaClient();

async function main() {
  // Initial system roles
  const roles = [
    {
      name: "HQ_ADMIN",
      description: "Manages the corporation and all branches",
    },
    {
      name: "BRANCH_MANAGER",
      description: "Manages an assigned pharmacy branch",
    },
    {
      name: "PHARMACIST",
      description: "Manages medicines and prescriptions",
    },
    {
      name: "CASHIER",
      description: "Handles sales and payments",
    },
    {
      name: "INVENTORY_MANAGER",
      description: "Manages medicine inventory and stock",
    },
  ];

  // Initial system permissions
  const permissions = [
    {
      name: "MANAGE_CORPORATION",
      description: "Manage corporation information",
    },
    { name: "MANAGE_BRANCHES", description: "Create and manage branches" },
    { name: "MANAGE_USERS", description: "Create and manage users" },
    { name: "MANAGE_ROLES", description: "Manage roles and permissions" },
    { name: "VIEW_MEDICINES", description: "View medicine catalog" },
    { name: "MANAGE_MEDICINES", description: "Create and update medicines" },
    { name: "MANAGE_INVENTORY", description: "Manage stock and inventory" },
    { name: "VIEW_INVENTORY", description: "View stock and inventory" },
    { name: "MANAGE_PURCHASES", description: "Manage medicine purchases" },
    { name: "VIEW_PURCHASES", description: "View medicine purchases" },
    { name: "MANAGE_SALES", description: "Manage pharmacy sales" },
    { name: "VIEW_SALES", description: "View pharmacy sales" },
    { name: "MANAGE_PRESCRIPTIONS", description: "Manage prescriptions" },
    { name: "VIEW_REPORTS", description: "View pharmacy reports" },
    {
      name: "VIEW_TAX_RATES",
      description: "View organization tax rates",
    },
    {
      name: "MANAGE_TAX_RATES",
      description: "Create and manage organization tax rates",
    },
    {
      name: "VIEW_AUDIT_LOGS",
      description: "View organization audit logs",
    },
  ];

  // Insert roles without creating duplicates
  for (const role of roles) {
    await prisma.role.upsert({
      where: { name: role.name },
      update: { description: role.description },
      create: role,
    });
  }

  // Insert permissions without creating duplicates
  for (const permission of permissions) {
    await prisma.permission.upsert({
      where: { name: permission.name },
      update: { description: permission.description },
      create: permission,
    });
  }

  // Assign permissions to roles
  const rolePermissions: Record<string, string[]> = {
    HQ_ADMIN: [
      "MANAGE_CORPORATION",
      "MANAGE_BRANCHES",
      "MANAGE_USERS",
      "MANAGE_ROLES",
      "VIEW_MEDICINES",
      "MANAGE_MEDICINES",
      "VIEW_INVENTORY",
      "MANAGE_INVENTORY",
      "MANAGE_PURCHASES",
      "VIEW_PURCHASES",
      "MANAGE_SALES",
      "VIEW_SALES",
      "MANAGE_PRESCRIPTIONS",
      "VIEW_REPORTS",
      "VIEW_TAX_RATES",
      "MANAGE_TAX_RATES",
      "VIEW_AUDIT_LOGS",
    ],

    BRANCH_MANAGER: [
      "MANAGE_USERS",
      "VIEW_MEDICINES",
      "VIEW_INVENTORY",
      "MANAGE_INVENTORY",
      "MANAGE_PURCHASES",
      "VIEW_PURCHASES",
      "MANAGE_SALES",
      "VIEW_SALES",
      "MANAGE_PRESCRIPTIONS",
      "VIEW_REPORTS",
      "VIEW_TAX_RATES",
      "MANAGE_TAX_RATES",
    ],

    PHARMACIST: [
      "VIEW_MEDICINES",
      "MANAGE_PRESCRIPTIONS",
      "MANAGE_SALES",
      "VIEW_SALES",
      "VIEW_TAX_RATES",
      "VIEW_INVENTORY",
    ],

    CASHIER: [
      "VIEW_MEDICINES",
      "VIEW_INVENTORY",
      "MANAGE_SALES",
      "VIEW_SALES",
      "VIEW_TAX_RATES",
    ],

    INVENTORY_MANAGER: [
      "VIEW_MEDICINES",
      "VIEW_INVENTORY",
      "MANAGE_INVENTORY",
      "MANAGE_PURCHASES",
      "VIEW_PURCHASES",
      "VIEW_TAX_RATES",
    ],
  };

  for (const [roleName, permissionNames] of Object.entries(rolePermissions)) {
    const role = await prisma.role.findUnique({
      where: { name: roleName },
    });

    if (!role) continue;

    const rolePermissionRecords = await prisma.permission.findMany({
      where: { name: { in: permissionNames } },
      select: { id: true },
    });

    await prisma.rolePermission.deleteMany({
      where: {
        roleId: role.id,
        permissionId: { notIn: rolePermissionRecords.map((item) => item.id) },
      },
    });

    for (const permission of rolePermissionRecords) {
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: permission.id,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId: permission.id,
        },
      });
    }
  }

  // ==========================================
  // SYNC SYSTEM ROLES WITH BETTER AUTH ORGANIZATIONS
  // ==========================================

  const organizations = await prisma.organization.findMany({
    select: { id: true },
  });

  for (const organization of organizations) {
    for (const [roleName, permissionNames] of Object.entries(rolePermissions)) {
      // Create or update the organization role definition.
      const roleDefinition = await prisma.organizationRoleDefinition.upsert({
        where: {
          organizationId_name: {
            organizationId: organization.id,
            name: roleName,
          },
        },
        update: {
          description: roles.find((role) => role.name === roleName)
            ?.description,
          isSystem: true,
        },
        create: {
          organizationId: organization.id,
          name: roleName,
          description: roles.find((role) => role.name === roleName)
            ?.description,
          isSystem: true,
        },
      });

      await prisma.organizationRole.deleteMany({
        where: {
          organizationId: organization.id,
          roleDefinitionId: roleDefinition.id,
          permission: { notIn: permissionNames },
        },
      });

      // Add the permissions to the Better Auth organization role.
      for (const permissionName of permissionNames) {
        await prisma.organizationRole.upsert({
          where: {
            roleDefinitionId_permission: {
              roleDefinitionId: roleDefinition.id,
              permission: permissionName,
            },
          },
          update: {
            role: roleName,
          },
          create: {
            id: randomUUID(),
            organizationId: organization.id,
            role: roleName,
            permission: permissionName,
            roleDefinitionId: roleDefinition.id,
          },
        });
      }
    }
  }

  console.log("Better Auth organization roles and permissions synchronized!");

  console.log("Roles and permissions seeded successfully!");
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
