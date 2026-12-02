
import type { ErrorRequestHandler } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";

type SafeBusinessError = {
  statusCode: number;
  message: string;
};

const safeBusinessErrors = new Map<string, SafeBusinessError>([
  [
    "Corporation not found",
    { statusCode: 404, message: "Corporation not found." },
  ],
  [
    "Corporation not found or already inactive",
    { statusCode: 404, message: "Corporation not found or already inactive." },
  ],
  ["Branch not found", { statusCode: 404, message: "Branch not found." }],
  [
    "Invalid branch assignment",
    { statusCode: 403, message: "Invalid branch assignment." },
  ],
  [
    "Your assigned branch is inactive",
    { statusCode: 403, message: "Your assigned branch is inactive." },
  ],
  [
    "Your account is not assigned to a branch",
    {
      statusCode: 403,
      message: "Your account is not assigned to a branch.",
    },
  ],
  [
    "Only HQ administrators can create HQ administrators",
    {
      statusCode: 403,
      message: "Only HQ administrators can create HQ administrators.",
    },
  ],
  [
    "You can only create users in your own branch",
    {
      statusCode: 403,
      message: "You can only create users in your own branch.",
    },
  ],
  [
    "A branch is required for this role",
    { statusCode: 403, message: "A branch is required for this role." },
  ],
  [
    "Cannot assign a user to an inactive branch",
    {
      statusCode: 403,
      message: "Cannot assign a user to an inactive branch.",
    },
  ],
  [
    "Cannot assign user to an inactive branch",
    {
      statusCode: 403,
      message: "Cannot assign user to an inactive branch.",
    },
  ],
  [
    "You can only keep users in your own branch",
    {
      statusCode: 403,
      message: "You can only keep users in your own branch.",
    },
  ],
  [
    "Only HQ administrators can have no branch",
    {
      statusCode: 403,
      message: "Only HQ administrators can have no branch.",
    },
  ],
  [
    "Only HQ administrators can assign roles",
    {
      statusCode: 403,
      message: "Only HQ administrators can assign roles.",
    },
  ],
  [
    "You cannot assign a role with permissions you do not have",
    {
      statusCode: 403,
      message: "You cannot assign a role with permissions you do not have.",
    },
  ],
  [
    "You cannot remove your own final HQ administrator access",
    {
      statusCode: 403,
      message: "You cannot remove your own final HQ administrator access.",
    },
  ],
  [
    "User is not a member of this organization",
    { statusCode: 403, message: "User is not a member of this organization." },
  ],
  [
    "Medicine category not found",
    { statusCode: 404, message: "Medicine category not found." },
  ],
  [
    "Cannot delete category because it contains medicines",
    {
      statusCode: 400,
      message: "Cannot delete category because it contains medicines.",
    },
  ],
  ["Role not found", { statusCode: 404, message: "Role not found." }],
  [
    "You are not a member of this organization",
    { statusCode: 403, message: "You are not a member of this organization." },
  ],
  [
    "Only HQ administrators can manage organization roles",
    {
      statusCode: 403,
      message: "Only HQ administrators can manage organization roles.",
    },
  ],
  [
    "A role with this name already exists",
    { statusCode: 400, message: "A role with this name already exists." },
  ],
  [
    "System role names cannot be changed",
    { statusCode: 400, message: "System role names cannot be changed." },
  ],
  [
    "System roles cannot be deleted",
    { statusCode: 400, message: "System roles cannot be deleted." },
  ],
  [
    "Cannot delete a role that is assigned to staff",
    {
      statusCode: 400,
      message: "Cannot delete a role that is assigned to staff.",
    },
  ],
  ["User not found", { statusCode: 404, message: "User not found." }],
  [
    "Role not found in this organization",
    { statusCode: 403, message: "Role not found in this organization." },
  ],
  [
    "Role definition not found in this organization",
    {
      statusCode: 403,
      message: "Role definition not found in this organization.",
    },
  ],
  [
    "You are not a member of this organization.",
    { statusCode: 403, message: "You are not a member of this organization." },
  ],
  [
    "You are not assigned to a branch.",
    { statusCode: 403, message: "You are not assigned to a branch." },
  ],
  [
    "You are not assigned to an active branch.",
    { statusCode: 403, message: "You are not assigned to an active branch." },
  ],
  [
    "You cannot approve returns for another branch.",
    {
      statusCode: 403,
      message: "You cannot approve returns for another branch.",
    },
  ],
  [
    "Only HQ administrators and branch managers can approve returns.",
    {
      statusCode: 403,
      message: "Only HQ administrators and branch managers can approve returns.",
    },
  ],
  [
    "Organization membership not found.",
    { statusCode: 403, message: "Organization membership not found." },
  ],
  [
    "Your account is not assigned to a branch.",
    {
      statusCode: 403,
      message: "Your account is not assigned to a branch.",
    },
  ],
  [
    "Invalid route parameter.",
    { statusCode: 400, message: "Invalid route parameter." },
  ],
  [
    "Authenticated user not found.",
    { statusCode: 401, message: "Authentication is required." },
  ],
  [
    "Notification not found.",
    { statusCode: 404, message: "Notification not found." },
  ],
  [
    "Branch not found or inactive.",
    { statusCode: 404, message: "Branch not found or inactive." },
  ],
  [
    "Cash sessions can only be used for cash refunds.",
    {
      statusCode: 400,
      message: "Cash sessions can only be used for cash refunds.",
    },
  ],
  [
    "An open cash session is required for cash refunds.",
    {
      statusCode: 400,
      message: "An open cash session is required for cash refunds.",
    },
  ],
  [
    "Cash session not found, closed, or not associated with this branch.",
    {
      statusCode: 400,
      message: "Cash session not found, closed, or not associated with this branch.",
    },
  ],
  [
    "Completed sale not found.",
    { statusCode: 404, message: "Completed sale not found." },
  ],
  [
    "Each sale item can only appear once in a return request.",
    {
      statusCode: 400,
      message: "Each sale item can only appear once in a return request.",
    },
  ],
  [
    "Sale return not found.",
    { statusCode: 404, message: "Sale return not found." },
  ],
  [
    "Requested return not found or has already been processed.",
    {
      statusCode: 404,
      message: "Requested return not found or has already been processed.",
    },
  ],
  [
    "Approved return not found or already completed.",
    {
      statusCode: 409,
      message: "Approved return not found or already completed.",
    },
  ],
  [
    "Invalid return calculation: previous returns exceed the original item value.",
    {
      statusCode: 400,
      message: "Invalid return calculation.",
    },
  ],
  [
    "A refund payment method is required when a refund is due.",
    {
      statusCode: 400,
      message: "A refund payment method is required when a refund is due.",
    },
  ],
  [
    "A cash session cannot be supplied when no monetary refund is due.",
    {
      statusCode: 400,
      message: "A cash session cannot be supplied when no monetary refund is due.",
    },
  ],
  [
    "Inventory record not found for the returned item.",
    {
      statusCode: 409,
      message: "Inventory record not found for the returned item.",
    },
  ],
]);

const getSafeBusinessError = (
  message: string | undefined,
): SafeBusinessError | undefined => {
  if (!message) return undefined;

  const exact = safeBusinessErrors.get(message);
  if (exact) return exact;

  if (message.startsWith("Invalid permissions:")) {
    return { statusCode: 400, message: "Invalid permissions." };
  }

  if (/^Sale item .+ does not belong to this sale\.$/.test(message)) {
    return {
      statusCode: 400,
      message: "Sale item does not belong to this sale.",
    };
  }

  if (
    /^Cannot return \d+ units\. Only \d+ units remain eligible for return\.$/.test(
      message,
    )
  ) {
    return {
      statusCode: 400,
      message: "Requested quantity exceeds the remaining eligible quantity.",
    };
  }

  if (
    /^Return quantity exceeds the remaining eligible quantity for sale item .+\.$/.test(
      message,
    )
  ) {
    return {
      statusCode: 400,
      message: "Return quantity exceeds the remaining eligible quantity.",
    };
  }

  if (/^Cannot restock expired batch .+\.$/.test(message)) {
    return {
      statusCode: 400,
      message: "Cannot restock an expired batch.",
    };
  }

  return undefined;
};

const getGenericClientMessage = (statusCode: number): string => {
  switch (statusCode) {
    case 400:
      return "Invalid request.";
    case 401:
      return "Authentication is required.";
    case 403:
      return "Access denied.";
    case 404:
      return "The requested resource was not found.";
    case 409:
      return "The request conflicts with the current resource state.";
    case 422:
      return "The request could not be processed.";
    default:
      return "The request could not be completed.";
  }
};

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  req,
  res,
  _next,
) => {
  let statusCode = 500;
  let message = "Internal server error";
  let errorCode = "UNKNOWN";
  let validationErrors:
    | { path: PropertyKey[]; message: string }[]
    | undefined;

  if (error instanceof ZodError) {
    errorCode = "VALIDATION_ERROR";
    statusCode = 400;
    message = "Invalid request data";
    validationErrors = error.issues.map((issue) => ({
      path: issue.path,
      message: issue.message,
    }));
  } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    errorCode = error.code;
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
      name?: string;
    };

    if (
      typeof err.name === "string" &&
      /^[A-Za-z0-9_]{1,50}$/.test(err.name)
    ) {
      errorCode = err.name;
    }

    const suppliedStatus = err.statusCode ?? err.status;

    if (
      typeof suppliedStatus === "number" &&
      suppliedStatus >= 400 &&
      suppliedStatus <= 599
    ) {
      statusCode = suppliedStatus;
    }

    const safeBusinessError = getSafeBusinessError(err.message);
    if (safeBusinessError) {
      statusCode = safeBusinessError.statusCode;
      message = safeBusinessError.message;
    } else if (statusCode < 500) {
      message = getGenericClientMessage(statusCode);
    }
  }

  console.error("API request failed", {
    method: req.method,
    errorCode,
    statusCode,
  });

  return res.status(statusCode).json({
    success: false,
    message,
    ...(validationErrors ? { errors: validationErrors } : {}),
  });
};
