import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import { admin, organization } from "better-auth/plugins";
import { ac, pharmacyRoles } from "../auth/permissions";

import bcrypt from "bcryptjs";
import prisma from "../config/prisma";

const assertCorporationActive = async (organizationId: string) => {
  const corporation = await prisma.corporation.findUnique({
    where: { id: organizationId },
    select: { isActive: true },
  });

  if (!corporation?.isActive) {
    throw new APIError("FORBIDDEN", {
      message: "This organization is inactive",
    });
  }
};

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql", // or "mysql", "sqlite"
  }),

  secret: process.env.AUTH_SECRET!,
  baseURL: process.env.BASE_URL!,

  trustedOrigins: [process.env.BASE_URL!],

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (!ctx.path.startsWith("/organization")) return;

      const session = await getSessionFromCtx(ctx);
      if (!session) return;

      const body =
        ctx.body && typeof ctx.body === "object"
          ? (ctx.body as Record<string, unknown>)
          : {};
      const query =
        ctx.query && typeof ctx.query === "object"
          ? (ctx.query as Record<string, unknown>)
          : {};

      if (ctx.path === "/organization/set-active") {
        if (typeof body.organizationId === "string") {
          await assertCorporationActive(body.organizationId);
        } else if (typeof body.organizationSlug === "string") {
          const organization = await prisma.organization.findUnique({
            where: { slug: body.organizationSlug },
            select: { id: true },
          });
          if (organization) {
            await assertCorporationActive(organization.id);
          }
        }
        return;
      }

      const activeOrganizationId = session.session.activeOrganizationId;
      if (activeOrganizationId) {
        await assertCorporationActive(activeOrganizationId);
      }

      const requestedOrganizationId =
        typeof body.organizationId === "string"
          ? body.organizationId
          : typeof query.organizationId === "string"
            ? query.organizationId
            : undefined;

      if (
        requestedOrganizationId &&
        requestedOrganizationId !== activeOrganizationId
      ) {
        await assertCorporationActive(requestedOrganizationId);
      }

      const requestedOrganizationSlug =
        typeof body.organizationSlug === "string"
          ? body.organizationSlug
          : typeof query.organizationSlug === "string"
            ? query.organizationSlug
            : undefined;
      if (requestedOrganizationSlug) {
        const organization = await prisma.organization.findUnique({
          where: { slug: requestedOrganizationSlug },
          select: { id: true },
        });
        if (organization) {
          await assertCorporationActive(organization.id);
        }
      }

      if (typeof body.invitationId === "string") {
        const invitation = await prisma.invitation.findUnique({
          where: { id: body.invitationId },
          select: { organizationId: true },
        });
        if (invitation) {
          await assertCorporationActive(invitation.organizationId);
        }
      }
    }),
  },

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
