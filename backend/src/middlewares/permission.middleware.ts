import type { Request, Response, NextFunction } from "express";
import prisma from "../config/prisma";

export const requirePermissions = (...requiredPermissions: string[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.authSession?.user.id;

      if (!userId) {
        return res.status(401).json({
          message: "Unauthorized. Please log in.",
        });
      }

      const userRoles = await prisma.userRole.findMany({
        where: {
          userId,
        },
        include: {
          role: {
            include: {
              permissions: {
                include: {
                  permission: true,
                },
              },
            },
          },
        },
      });

      const assignedPermissions = new Set(
        userRoles.flatMap((userRole) =>
          userRole.role.permissions.map(
            (rolePermission) => rolePermission.permission.name
          )
        )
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

      next();
    } catch (error) {
      next(error);
    }
  };
};