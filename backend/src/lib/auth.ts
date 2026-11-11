import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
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

    advanced: {
      database: {
        validateSchema: false,
      },
    },
  },
});
