
import type { ErrorRequestHandler } from "express";
import { Prisma } from "@prisma/client";

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  req,
  res,
  _next,
) => {
  console.error("API Error:", error);

  let statusCode = 500;
  let message = "Internal server error";

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P2002":
        statusCode = 409;
        message = "A record with this information already exists.";
        break;

      case "P2025":
        statusCode = 404;
        message = "The requested record was not found.";
        break;

      case "P2003":
        statusCode = 400;
        message = "This operation violates a related record constraint.";
        break;

      case "P2024":
        statusCode = 503;
        message = "Database connection timeout. Please try again.";
        break;
    }
  } else if (typeof error === "object" && error !== null) {
    const err = error as {
      status?: number;
      statusCode?: number;
      message?: string;
    };

    const suppliedStatus = err.statusCode ?? err.status;

    if (
      typeof suppliedStatus === "number" &&
      suppliedStatus >= 400 &&
      suppliedStatus <= 599
    ) {
      statusCode = suppliedStatus;
    }

    if (statusCode < 500 && err.message) {
      message = err.message;
    }
  }

  return res.status(statusCode).json({
    success: false,
    message,
  });
};
