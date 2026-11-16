
import { Request, Response } from "express";
import * as roleService from "../services/role.service";

export const getAllRoles = async (req: Request, res: Response) => {
  try {
    if (!req.organizationId) {
      return res.status(403).json({
        message: "No active organization found",
      });
    }

    const roles = await roleService.getAllRoles(req.organizationId);

    return res.status(200).json({
      message: "Organization roles retrieved successfully",
      data: roles,
    });
  } catch (error: any) {
    return res.status(500).json({
      message: error.message || "Failed to retrieve roles",
    });
  }
};

export const getRoleById = async (req: Request, res: Response) => {
  try {
    if (!req.organizationId) {
      return res.status(403).json({
        message: "No active organization found",
      });
    }

    const role = await roleService.getRoleById(
      req.organizationId,
      req.params.id as string,
    );

    return res.status(200).json({
      message: "Organization role retrieved successfully",
      data: role,
    });
  } catch (error: any) {
    const status = error.message === "Role not found" ? 404 : 500;

    return res.status(status).json({
      message: error.message || "Failed to retrieve role",
    });
  }
};

export const getAllPermissions = async (
  _req: Request,
  res: Response,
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
