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
        include: {
          memberRoles: {
            where: {
              roleDefinition: { organizationId },
            },
            select: {
              roleDefinitionId: true,
            },
          },
        },
      });

      if (!membership) {
        return res.status(403).json({
          message: "You are not a member of this organization.",
        });
      }

      const primaryRole = await prisma.organizationRoleDefinition.findFirst({
        where: {
          organizationId,
          name: membership.role,
        },
        select: { id: true },
      });

      const roleDefinitionIds = [
        ...new Set([
          ...(primaryRole ? [primaryRole.id] : []),
          ...membership.memberRoles.map(
            (item) => item.roleDefinitionId,
          ),
        ]),
      ];

      if (roleDefinitionIds.length === 0) {
        return res.status(403).json({
          message: "No valid roles are assigned to this membership.",
        });
      }

      const permissions = await prisma.organizationRole.findMany({
        where: {
          organizationId,
          roleDefinitionId: { in: roleDefinitionIds },
          roleDefinition: { organizationId },
        },
        select: {
          permission: true,
        },
      });

      const assignedPermissions = new Set(
        permissions.map((item) => item.permission),
      );

      const missingPermissions = requiredPermissions.filter(
        (permission) => !assignedPermissions.has(permission),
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