import type { Request, Response, NextFunction } from "express";
import { getEffectiveMembershipPermissions } from "../services/effective-permissions.service";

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

      const effective = await getEffectiveMembershipPermissions(organizationId, userId);
      if (!effective) {
        return res.status(403).json({
          message: "You are not a member of this organization.",
        });
      }

      if (!effective.hasValidRoles) {
        return res.status(403).json({
          message: "No valid roles are assigned to this membership.",
        });
      }

      const assignedPermissions = new Set(effective.permissions);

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
