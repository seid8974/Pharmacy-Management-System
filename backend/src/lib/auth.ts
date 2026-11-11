import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import bcrypt from "bcryptjs";
import prisma from "../config/prisma";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql", // or "mysql", "sqlite"
  }),

  secret: process.env.AUTH_SECRET!,
  baseUrl: process.env.BASE_URL!,

  trustedOrigins: [process.env.BASE_URL!],

  emailAndPassword: {
    enabled: true,


    // only authenticate users that have been verified
    disableSignUp: false,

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
});
