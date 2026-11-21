import { Request, Response } from "express";
import * as userService from "../services/user.service";
import {
  createUserSchema,
  updateUserSchema,
  assignRoleSchema,
} from "../schemas/user.schema";
import { recordAudit } from "../lib/audit";

const getRequestContext = (req: Request) => ({
  corporationId: req.organizationId,
  actorUserId: req.authSession?.user.id,
});

// Create a new user
export const createUser = async (req: Request, res: Response) => {
  try {
    const { corporationId, actorUserId } = getRequestContext(req);

    if (!corporationId || !actorUserId) {
      return res.status(403).json({
        message: "Authentication or organization context is missing.",
      });
    }

    const validatedData = createUserSchema.parse(req.body);
    const user = await userService.createUser(
      validatedData,
      corporationId,
      actorUserId,
    );

    await recordAudit(req, {
      action: "CREATE",
      entity: "USER",
      entityId: user.id,
      description: "Created a new user",
    });

    return res
      .status(201)
      .json({ message: "User created successfully", data: user });
  } catch (error: any) {
    return res
      .status(400)
      .json({ message: error.message || "Failed to create user" });
  }
};

// Get all users
export const getAllUsers = async (req: Request, res: Response) => {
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
  } catch (error: any) {
    return res
      .status(500)
      .json({ message: error.message || "Failed to retrieve users" });
  }
};

// Get one user
export const getUserById = async (req: Request, res: Response) => {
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
  } catch (error: any) {
    const status = error.message === "User not found" ? 404 : 403;
    return res
      .status(status)
      .json({ message: error.message || "Failed to retrieve user" });
  }
};

// Update user
export const updateUser = async (req: Request, res: Response) => {
  try {
    const { corporationId, actorUserId } = getRequestContext(req);

    if (!corporationId || !actorUserId) {
      return res.status(403).json({
        message: "Authentication or organization context is missing.",
      });
    }

    const validatedData = updateUserSchema.parse(req.body);
    const user = await userService.updateUser(
      req.params.id as string,
      validatedData,
      corporationId,
      actorUserId,
    );

    await recordAudit(req, {
      action: "UPDATE",
      entity: "USER",
      entityId: user.id,
      description: "Updated user information",
    });

    return res
      .status(200)
      .json({ message: "User updated successfully", data: user });
  } catch (error: any) {
    const status = error.message === "User not found" ? 404 : 403;
    return res
      .status(status)
      .json({ message: error.message || "Failed to update user" });
  }
};

// Assign role to user
export const assignRole = async (req: Request, res: Response) => {
  try {
    const { corporationId, actorUserId } = getRequestContext(req);

    if (!corporationId || !actorUserId) {
      return res.status(403).json({
        message: "Authentication or organization context is missing.",
      });
    }

    const validatedData = assignRoleSchema.parse(req.body);
    const user = await userService.assignRole(
      req.params.id as string,
      validatedData,
      corporationId,
      actorUserId,
    );

    await recordAudit(req, {
      action: "ASSIGN_ROLE",
      entity: "USER",
      entityId: user.id,
      description: "Assigned a role to a user",
    });

    return res
      .status(200)
      .json({ message: "Role assigned successfully", data: user });
  } catch (error: any) {
    const status = error.message === "User not found" ? 404 : 403;
    return res
      .status(status)
      .json({ message: error.message || "Failed to assign role" });
  }
};
