import type { Request, Response, NextFunction } from "express";
import {
  createCustomerSchema,
  updateCustomerSchema,
} from "../schemas/customer.schema";
import * as customerService from "../services/customer.service";

import { createAuditEvent } from "../lib/audit";

export const createCustomer = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = createCustomerSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid customer information.",
        errors: parsed.error.flatten(),
      });
    }

    const auditEvent = createAuditEvent(req, {
      action: "CREATE",
      entity: "CUSTOMER",
      description: "Created a customer",
    });

    const customer = await customerService.createCustomer(
      parsed.data,
      req.organizationId!,
      auditEvent,
    );

    return res.status(201).json({
      message: "Customer created successfully.",
      customer,
    });
  } catch (error) {
    return next(error);
  }
};

export const getCustomers = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const search =
      typeof req.query.search === "string"
        ? req.query.search.trim()
        : undefined;

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));

    const result = await customerService.getCustomers(
      req.organizationId!,
      search,
      page,
      limit,
    );

    return res.status(200).json({
      message: "Customers retrieved successfully.",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
};

export const getCustomerById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const customer = await customerService.getCustomerById(
      req.params.id as string,
      req.organizationId!,
    );

    return res.status(200).json({
      message: "Customer retrieved successfully.",
      customer,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateCustomer = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const parsed = updateCustomerSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid customer information.",
        errors: parsed.error.flatten(),
      });
    }

    const auditEvent = createAuditEvent(req, {
      action: "UPDATE",
      entity: "CUSTOMER",
      entityId: req.params.id as string,
      description: "Updated a customer",
    });

    const customer = await customerService.updateCustomer(
      req.params.id as string,
      parsed.data,
      req.organizationId!,
      auditEvent,
    );

    return res.status(200).json({
      message: "Customer updated successfully.",
      customer,
    });
  } catch (error) {
    return next(error);
  }
};

export const deactivateCustomer = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const auditEvent = createAuditEvent(req, {
      action: "DEACTIVATE",
      entity: "CUSTOMER",
      entityId: req.params.id as string,
      description: "Deactivated a customer",
    });

    const customer = await customerService.deactivateCustomer(
      req.params.id as string,
      req.organizationId!,
      auditEvent,
    );

    return res.status(200).json({
      message: "Customer deactivated successfully.",
      customer,
    });
  } catch (error) {
    return next(error);
  }
};
