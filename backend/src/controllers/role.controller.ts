import type { NextFunction, Request, Response } from "express";
import * as roleService from "../services/role.service";
import { createRoleSchema, updateRoleSchema } from "../schemas/role.schema";
import { createAuditEvent } from "../lib/audit";

export const getAllRoles = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.organizationId) {
      return res.status(403).json({ message: "No active organization found" });
    }

    const roles = await roleService.getAllRoles(req.organizationId);

    return res.status(200).json({
      message: "Organization roles retrieved successfully",
      data: roles,
    });
  } catch (error) {
    return next(error);
  }
};

export const getRoleById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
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
  } catch (error) {
    return next(error);
  }
};

export const getAllPermissions = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const permissions = await roleService.getAllPermissions();

    return res.status(200).json({
      message: "Permissions retrieved successfully",
      data: permissions,
    });
  } catch (error) {
    return next(error);
  }
};

export const createRole = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.organizationId) {
      return res.status(403).json({ message: "No active organization found" });
    }
    const actorUserId = req.authSession?.user.id;

    if (!actorUserId) {
      return res.status(401).json({ message: "Authentication is required" });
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

    const auditEvent = createAuditEvent(req, {
      action: "CREATE",
      entity: "ROLE",
      description: "Created an organization role",
    });

    const role = await roleService.createRole(
      req.organizationId,
      actorUserId,
      {
        name: validation.data.name,
        description: validation.data.description ?? null,
        permissions: validation.data.permissions,
      },
      auditEvent,
    );

    return res.status(201).json({
      message: "Role created successfully",
      data: role,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateRole = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.organizationId) {
      return res.status(403).json({ message: "No active organization found" });
    }
    const actorUserId = req.authSession?.user.id;

    if (!actorUserId) {
      return res.status(401).json({ message: "Authentication is required" });
    }

    const validation = updateRoleSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Invalid role data",
        errors: validation.error.flatten(),
      });
    }

    const auditEvent = createAuditEvent(req, {
      action: "UPDATE",
      entity: "ROLE",
      entityId: req.params.id as string,
      description: "Updated an organization role",
    });

    const role = await roleService.updateRole(
      req.organizationId,
      req.params.id as string,
      actorUserId,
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
      auditEvent,
    );

    return res.status(200).json({
      message: "Role updated successfully",
      data: role,
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteRole = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.organizationId) {
      return res.status(403).json({ message: "No active organization found" });
    }
    const actorUserId = req.authSession?.user.id;

    if (!actorUserId) {
      return res.status(401).json({ message: "Authentication is required" });
    }

    const auditEvent = createAuditEvent(req, {
      action: "DELETE",
      entity: "ROLE",
      entityId: req.params.id as string,
      description: "Deleted an organization role",
    });

    const result = await roleService.deleteRole(
      req.organizationId,
      req.params.id as string,
      actorUserId,
      auditEvent,
    );

    return res.status(200).json({
      message: "Role deleted successfully",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};
