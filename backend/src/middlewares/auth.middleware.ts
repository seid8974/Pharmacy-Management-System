import type { Request, Response, NextFunction } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth";

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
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

    // Attach authenticated session to request
    req.authSession = session;

    next();
  } catch (error) {
    next(error);
  }
};