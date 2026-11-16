
import type { Request, Response, NextFunction } from "express";
import prisma from "../config/prisma";

export const requirePermissions = (...requiredPermissions: string[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.authSession?.user.id;
      const organizationId = req.organizationId;

      if (!userId || !organizationId) {
        return res.status(401).json({
          message: "Authentication and active organization are required.",
        });
      }

      const membership = await prisma.member.findUnique({
        where: {
          organizationId_userId: {
            organizationId,
            userId,
          },
        },
      });

      if (!membership) {
        return res.status(403).json({
          message: "You are not a member of this organization.",
        });
      }

      const memberRoles = await prisma.memberRole.findMany({
        where: {
          memberId: membership.id,
        },
        select: {
          role: true,
        },
      });

      const assignedRoles = [
        ...new Set([
          membership.role,
          ...memberRoles.map((item) => item.role),
        ]),
      ];

      const organizationPermissions =
        await prisma.organizationRole.findMany({
          where: {
            organizationId,
            role: {
              in: assignedRoles,
            },
          },
          select: {
            permission: true,
          },
        });

      const assignedPermissions = new Set(
        organizationPermissions.map((item) => item.permission)
      );

      const missingPermissions = requiredPermissions.filter(
        (permission) => !assignedPermissions.has(permission)
      );

      if (missingPermissions.length > 0) {
        return res.status(403).json({
          message: "Forbidden. You do not have the required permissions.",
          missingPermissions,
        });
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
};
