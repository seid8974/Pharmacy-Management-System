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

    const organizationId = session.session.activeOrganizationId;

    if (!organizationId) {
      return res.status(403).json({
        message: "No active organization is selected.",
      });
    }

    const corporation = await prisma.corporation.findFirst({
      where: {
        id: organizationId,
        isActive: true,
      },
      select: { id: true },
    });

    if (!corporation) {
      return res.status(403).json({
        message: "The active organization is unavailable.",
      });
    }

    // Verify that this user is actually a member of this organization.
    const member = await prisma.member.findUnique({
      where: {
        organizationId_userId: {
          organizationId,
          userId: session.user.id,
        },
      },
      include: {
        branch: {
          select: {
            corporationId: true,
            isActive: true,
          },
        },
      },
    });

    if (!member) {
      return res.status(403).json({
        message: "You are not a member of this organization.",
      });
    }

    if (member.branchId) {
      if (!member.branch || member.branch.corporationId !== organizationId) {
        return res.status(403).json({
          message: "Invalid branch assignment.",
        });
      }

      if (!member.branch.isActive) {
        return res.status(403).json({
          message: "Your assigned branch is inactive.",
        });
      }
    }

    req.organizationId = organizationId;
    req.memberBranchId = member.branchId;
    req.authSession = session;

    return next();
  } catch (error) {
    return next(error);
  }
};
