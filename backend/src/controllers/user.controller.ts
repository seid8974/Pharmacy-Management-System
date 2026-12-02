import type { NextFunction, Request, Response } from "express";
import * as userService from "../services/user.service";
import {
  createUserSchema,
  updateUserSchema,
  assignRoleSchema,
} from "../schemas/user.schema";
import { createAuditEvent } from "../lib/audit";

const getRequestContext = (req: Request) => ({
  corporationId: req.organizationId,
  actorUserId: req.authSession?.user.id,
});

// Create a new user
export const createUser = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { corporationId, actorUserId } = getRequestContext(req);

    if (!corporationId || !actorUserId) {
      return res.status(403).json({
        message: "Authentication or organization context is missing.",
      });
    }

    const validatedData = createUserSchema.parse(req.body);
    const auditEvent = createAuditEvent(req, {
      action: "CREATE",
      entity: "USER",
      ...(typeof validatedData.branchId === "string"
        ? { branchId: validatedData.branchId }
        : {}),
      description: "Created a staff user",
    });
    const user = await userService.createUser(
      validatedData,
      corporationId,
      actorUserId,
      auditEvent,
    );

    return res
      .status(201)
      .json({ message: "User created successfully", data: user });
  } catch (error) {
    return next(error);
  }
};

// Get all users
export const getAllUsers = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { corporationId, actorUserId } = getRequestContext(req);

    if (!corporationId || !actorUserId) {
      return res.status(403).json({
        message: "Authentication or organization context is missing.",
      });
    }

    const users = await userService.getAllUsers(corporationId, actorUserId);

    return res
      .status(200)
      .json({ message: "Users retrieved successfully", data: users });
  } catch (error) {
    return next(error);
  }
};

// Get one user
export const getUserById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { corporationId, actorUserId } = getRequestContext(req);

    if (!corporationId || !actorUserId) {
      return res.status(403).json({
        message: "Authentication or organization context is missing.",
      });
    }

    const user = await userService.getUserById(
      req.params.id as string,
      corporationId,
      actorUserId,
    );

    return res
      .status(200)
      .json({ message: "User retrieved successfully", data: user });
  } catch (error) {
    return next(error);
  }
};

// Update user
export const updateUser = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { corporationId, actorUserId } = getRequestContext(req);

    if (!corporationId || !actorUserId) {
      return res.status(403).json({
        message: "Authentication or organization context is missing.",
      });
    }

    const validatedData = updateUserSchema.parse(req.body);
    const auditEvent = createAuditEvent(req, {
      action: "UPDATE",
      entity: "USER",
      entityId: req.params.id as string,
      description: "Updated staff user information",
    });
    const user = await userService.updateUser(
      req.params.id as string,
      validatedData,
      corporationId,
      actorUserId,
      auditEvent,
    );

    return res
      .status(200)
      .json({ message: "User updated successfully", data: user });
  } catch (error) {
    return next(error);
  }
};

// Assign role to user
export const assignRole = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { corporationId, actorUserId } = getRequestContext(req);

    if (!corporationId || !actorUserId) {
      return res.status(403).json({
        message: "Authentication or organization context is missing.",
      });
    }

    const validatedData = assignRoleSchema.parse(req.body);
    const auditEvent = createAuditEvent(req, {
      action: "ASSIGN_ROLE",
      entity: "USER",
      entityId: req.params.id as string,
      description: "Assigned a role to a staff user",
    });
    const user = await userService.assignRole(
      req.params.id as string,
      validatedData,
      corporationId,
      actorUserId,
      auditEvent,
    );

    return res
      .status(200)
      .json({ message: "Role assigned successfully", data: user });
  } catch (error) {
    return next(error);
  }
};
