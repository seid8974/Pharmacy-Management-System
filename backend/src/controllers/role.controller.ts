import type { Request, Response } from "express";
import * as roleService from "../services/role.service";
import { createRoleSchema, updateRoleSchema } from "../schemas/role.schema";
import { recordAudit } from "../lib/audit";

const getStatusCode = (message: string) => {
  if (message === "Role not found") return 404;

  if (
    message.includes("already exists") ||
    message.includes("Invalid permissions") ||
    message.includes("System role") ||
    message.includes("Cannot delete")
  ) {
    return 400;
  }

  return 500;
};

export const getAllRoles = async (req: Request, res: Response) => {
  try {
    if (!req.organizationId) {
      return res.status(403).json({ message: "No active organization found" });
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
      return res.status(403).json({ message: "No active organization found" });
    }

    const role = await roleService.getRoleById(
      req.organizationId,
      req.params.id as string,
    );

    return res.status(200).json({
      message: "Role retrieved successfully",
      data: role,
    });
  } catch (error: any) {
    return res.status(getStatusCode(error.message)).json({
      message: error.message || "Failed to retrieve role",
    });
  }
};

export const getAllPermissions = async (_req: Request, res: Response) => {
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

export const createRole = async (req: Request, res: Response) => {
  try {
    if (!req.organizationId) {
      return res.status(403).json({ message: "No active organization found" });
    }

    const validation = createRoleSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Invalid role data",
        errors: validation.error.flatten(),
      });
    }

    // const role = await roleService.createRole(
    //   req.organizationId,
    //   validation.data,
    // );

    const role = await roleService.createRole(req.organizationId, {
      name: validation.data.name,
      description: validation.data.description ?? null,
      permissions: validation.data.permissions,
    });

    await recordAudit(req, {
      action: "CREATE",
      entity: "ROLE",
      entityId: role.id,
      description: `Created role: ${role.name}`,
    });

    return res.status(201).json({
      message: "Role created successfully",
      data: role,
    });
  } catch (error: any) {
    return res.status(getStatusCode(error.message)).json({
      message: error.message || "Failed to create role",
    });
  }
};

export const updateRole = async (req: Request, res: Response) => {
  try {
    if (!req.organizationId) {
      return res.status(403).json({ message: "No active organization found" });
    }

    const validation = updateRoleSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Invalid role data",
        errors: validation.error.flatten(),
      });
    }

    const role = await roleService.updateRole(
      req.organizationId,
      req.params.id as string,
      {
        ...(validation.data.name !== undefined
          ? { name: validation.data.name }
          : {}),
        ...(validation.data.description !== undefined
          ? { description: validation.data.description }
          : {}),
        ...(validation.data.permissions !== undefined
          ? { permissions: validation.data.permissions }
          : {}),
      },
    );

    await recordAudit(req, {
      action: "UPDATE",
      entity: "ROLE",
      entityId: role.id,
      description: `Updated role: ${role.name}`,
    });

    return res.status(200).json({
      message: "Role updated successfully",
      data: role,
    });
  } catch (error: any) {
    return res.status(getStatusCode(error.message)).json({
      message: error.message || "Failed to update role",
    });
  }
};

export const deleteRole = async (req: Request, res: Response) => {
  try {
    if (!req.organizationId) {
      return res.status(403).json({ message: "No active organization found" });
    }

    const result = await roleService.deleteRole(
      req.organizationId,
      req.params.id as string,
    );

    await recordAudit(req, {
      action: "DELETE",
      entity: "ROLE",
      entityId: req.params.id as string,
      description: "Deleted an organization role",
    });

    return res.status(200).json({
      message: "Role deleted successfully",
      data: result,
    });
  } catch (error: any) {
    return res.status(getStatusCode(error.message)).json({
      message: error.message || "Failed to delete role",
    });
  }
};
