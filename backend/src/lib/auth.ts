import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { admin, organization } from "better-auth/plugins";
import { ac, pharmacyRoles } from "../auth/permissions";

import bcrypt from "bcryptjs";
import prisma from "../config/prisma";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql", // or "mysql", "sqlite"
  }),

  secret: process.env.AUTH_SECRET!,
  baseURL: process.env.BASE_URL!,

  trustedOrigins: [process.env.BASE_URL!],

  user: {
    additionalFields: {
      firstName: {
        type: "string",
        required: true,
        input: false,
      },
      lastName: {
        type: "string",
        required: true,
        input: false,
      },
      corporationId: {
        type: "string",
        required: true,
        input: false,
      },
      branchId: {
        type: "string",
        required: false,
        input: false,
      },
      status: {
        type: "string",
        required: true,
        input: false,
      },
    },
  },

  emailAndPassword: {
    enabled: true,

    disableSignUp: true,

    // password hashing and verification
    password: {
      hash: async (password: string) => {
        return bcrypt.hash(password, 12);
      },

      verify: async ({ password, hash }) => {
        return bcrypt.compare(password, hash);
      },
    },
  },

  // advanced: {
  //   database: {
  //     validateSchema: false,
  //   },
  // },

  plugins: [
    // admin({
    //   defaultRole: "user",
    //   adminRoles: ["admin"],
    // }),
    admin({
      defaultRole: "user",
      adminUserIds: (process.env.PLATFORM_ADMIN_USER_IDS || "")
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    }),
    organization({
      ac, // Must be defined in order for dynamic access control to work
      roles: pharmacyRoles,
      dynamicAccessControl: {
        enabled: true,
      },

      schema: {
        member: {
          additionalFields: {
            branchId: {
              type: "string",
              required: false,
              input: false,
            },
          },
        },
      },
    }),
  ],
});
