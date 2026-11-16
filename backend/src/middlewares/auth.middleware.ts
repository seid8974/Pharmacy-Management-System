import type { Request, Response, NextFunction } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth";
import prisma from "../config/prisma";

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    // No valid session
    if (!session) {
      return res.status(401).json({
        message: "Unauthorized. Please log in.",
      });
    }

    // Only active staff can access the system
    if (session.user.status !== "ACTIVE") {
      return res.status(403).json({
        message: "Your account is inactive or suspended.",
      });
    }

    // Prefer the Organization selected in the Better Auth session.
    // Fall back to the legacy corporationId during this transition.
    const organizationId =
      session.session.activeOrganizationId || session.user.corporationId;

    if (!organizationId) {
      return res.status(403).json({
        message: "No active organization is selected.",
      });
    }

    // Verify that this user is actually a member of this organization.
    const member = await prisma.member.findFirst({
      where: {
        organizationId,
        userId: session.user.id,
      },
      select: {
        branchId: true,
      },
    });

    if (!member) {
      return res.status(403).json({
        message: "You are not a member of this organization.",
      });
    }

    req.organizationId = organizationId;
    req.memberBranchId = member.branchId;

    // Attach authenticated session to request
    req.authSession = session;

   return next();
  } catch (error) {
    return next(error);
  }
};
