import { PrismaClient } from "@prisma/client";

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
    { name: "MANAGE_PURCHASES", description: "Manage medicine purchases" },
    { name: "MANAGE_SALES", description: "Manage pharmacy sales" },
    { name: "MANAGE_PRESCRIPTIONS", description: "Manage prescriptions" },
    { name: "VIEW_REPORTS", description: "View pharmacy reports" },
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
      "MANAGE_INVENTORY",
      "MANAGE_PURCHASES",
      "MANAGE_SALES",
      "MANAGE_PRESCRIPTIONS",
      "VIEW_REPORTS",
    ],

    BRANCH_MANAGER: [
      "MANAGE_USERS",
      "VIEW_MEDICINES",
      "MANAGE_INVENTORY",
      "MANAGE_PURCHASES",
      "MANAGE_SALES",
      "MANAGE_PRESCRIPTIONS",
      "VIEW_REPORTS",
    ],

    PHARMACIST: ["VIEW_MEDICINES", "MANAGE_PRESCRIPTIONS", "MANAGE_SALES"],

    CASHIER: ["VIEW_MEDICINES", "MANAGE_SALES"],

    INVENTORY_MANAGER: [
      "VIEW_MEDICINES",
      "MANAGE_INVENTORY",
      "MANAGE_PURCHASES",
    ],

  };

  for (const [roleName, permissionNames] of Object.entries(rolePermissions)) {
    const role = await prisma.role.findUnique({
      where: { name: roleName },
    });

    if (!role) continue;

    for (const permissionName of permissionNames) {
      const permission = await prisma.permission.findUnique({
        where: { name: permissionName },
      });

      if (!permission) continue;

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
