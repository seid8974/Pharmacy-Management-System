import type { NextFunction, Request, Response } from "express";
import { getEffectiveMembershipPermissions } from "../services/effective-permissions.service";

export async function getCurrentMembershipPermissions(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = req.authSession?.user.id;
    const organizationId = req.organizationId;
    if (!userId || !organizationId) {
      return res.status(401).json({ message: "Authentication and active organization are required." });
    }

    const effective = await getEffectiveMembershipPermissions(organizationId, userId);
    if (!effective) {
      return res.status(403).json({ message: "You are not a member of this organization." });
    }
    if (!effective.hasValidRoles) {
      return res.status(403).json({ message: "No valid roles are assigned to this membership." });
    }

    return res.status(200).json({
      message: "Effective membership permissions retrieved successfully.",
      data: {
        roles: { primary: effective.primaryRole, additional: effective.additionalRoles },
        permissions: effective.permissions,
        assignedBranch: effective.assignedBranch,
      },
    });
  } catch (error) {
    return next(error);
  }
}
