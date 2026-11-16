
import type { Request, Response, NextFunction } from "express";
import prisma from "../config/prisma";

export const requireRoles = (...allowedRoles: string[]) => {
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

      const assignedRoles = new Set([
        membership.role,
        ...memberRoles.map((item) => item.role),
      ]);

      const hasRole = allowedRoles.some((role) =>
        assignedRoles.has(role)
      );

      if (!hasRole) {
        return res.status(403).json({
          message: "Forbidden. You do not have the required role.",
          requiredRoles: allowedRoles,
        });
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
};
