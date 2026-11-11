import type { Request, Response, NextFunction } from "express";
import prisma from "../config/prisma";

export const requireRoles = (...allowedRoles: string[]) => {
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
          role: true,
        },
      });

      const assignedRoles = userRoles.map(
        (userRole) => userRole.role.name
      );

      const hasRole = allowedRoles.some((role) =>
        assignedRoles.includes(role)
      );

      if (!hasRole) {
        return res.status(403).json({
          message: "Forbidden. You do not have the required role.",
          requiredRoles: allowedRoles,
        });
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};