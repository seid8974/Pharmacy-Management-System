
import { Request, Response } from "express";
import * as roleService from "../services/role.service";

// Get all roles
export const getAllRoles = async (_req: Request, res: Response) => {
  try {
    const roles = await roleService.getAllRoles();

    return res.status(200).json({
      message: "Roles retrieved successfully",
      data: roles,
    });
  } catch (error: any) {
    return res.status(500).json({
      message: error.message || "Failed to retrieve roles",
    });
  }
};

// Get one role
export const getRoleById = async (req: Request, res: Response) => {
  try {
    const role = await roleService.getRoleById(req.params.id as string);

    return res.status(200).json({
      message: "Role retrieved successfully",
      data: role,
    });
  } catch (error: any) {
    const status = error.message === "Role not found" ? 404 : 500;

    return res.status(status).json({
      message: error.message || "Failed to retrieve role",
    });
  }
};

// Get all permissions
export const getAllPermissions = async (
  _req: Request,
  res: Response
) => {
  try {
    const permissions = await roleService.getAllPermissions();

    return res.status(200).json({
      message: "Permissions retrieved successfully",
      data: permissions,
    });
  } catch (error: any) {
    return res.status(500).json({
      message: error.message || "Failed to retrieve permissions",
    });
  }
};
