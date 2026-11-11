import { Request, Response } from "express";
import * as userService from "../services/user.service";
import {
  createUserSchema,
  updateUserSchema,
  assignRoleSchema,
} from "../schemas/user.schema";

// Create a new user
export const createUser = async (req: Request, res: Response) => {
  try {
    const corporationId = req.authSession?.user.corporationId;

    if (!corporationId) {
      return res.status(403).json({
        message: "Your account is not associated with a corporation.",
      });
    }

    const validatedData = createUserSchema.parse(req.body);

    const user = await userService.createUser(validatedData, corporationId);

    return res.status(201).json({
      message: "User created successfully",
      data: user,
    });
  } catch (error: any) {
    return res.status(400).json({
      message: error.message || "Failed to create user",
    });
  }
};

// Get all users
export const getAllUsers = async (req: Request, res: Response) => {
  try {
    const corporationId = req.authSession?.user.corporationId;

    if (!corporationId) {
      return res.status(403).json({
        message: "Your account is not associated with a corporation.",
      });
    }

    const users = await userService.getAllUsers(corporationId);

    return res.status(200).json({
      message: "Users retrieved successfully",
      data: users,
    });
  } catch (error: any) {
    return res.status(500).json({
      message: error.message || "Failed to retrieve users",
    });
  }
};

// Get one user
export const getUserById = async (req: Request, res: Response) => {
  try {
    const corporationId = req.authSession?.user.corporationId;

    if (!corporationId) {
      return res.status(403).json({
        message: "Your account is not associated with a corporation.",
      });
    }

    const user = await userService.getUserById(
      req.params.id as string,
      corporationId,
    );

    return res.status(200).json({
      message: "User retrieved successfully",
      data: user,
    });
  } catch (error: any) {
    const status = error.message === "User not found" ? 404 : 500;

    return res.status(status).json({
      message: error.message || "Failed to retrieve user",
    });
  }
};

// Update user
export const updateUser = async (req: Request, res: Response) => {
  try {
    const corporationId = req.authSession?.user.corporationId;

    if (!corporationId) {
      return res.status(403).json({
        message: "Your account is not associated with a corporation.",
      });
    }

    const validatedData = updateUserSchema.parse(req.body);

    const user = await userService.updateUser(
      req.params.id as string,
      validatedData,
      corporationId,
    );

    return res.status(200).json({
      message: "User updated successfully",
      data: user,
    });
  } catch (error: any) {
    const status = error.message === "User not found" ? 404 : 400;

    return res.status(status).json({
      message: error.message || "Failed to update user",
    });
  }
};

// Assign role to user
export const assignRole = async (req: Request, res: Response) => {
  try {
    const corporationId = req.authSession?.user.corporationId;

    if (!corporationId) {
      return res.status(403).json({
        message: "Your account is not associated with a corporation.",
      });
    }

    const validatedData = assignRoleSchema.parse(req.body);

    const user = await userService.assignRole(
      req.params.id as string,
      validatedData,
      corporationId,
    );

    return res.status(200).json({
      message: "Role assigned successfully",
      data: user,
    });
  } catch (error: any) {
    const status = error.message === "User not found" ? 404 : 400;

    return res.status(status).json({
      message: error.message || "Failed to assign role",
    });
  }
};
