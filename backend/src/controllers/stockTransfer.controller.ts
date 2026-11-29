
import type { Request, Response, NextFunction } from "express";

import {
  createStockTransferSchema,
  stockTransferQuerySchema,
  stockTransferIdSchema,
  rejectStockTransferSchema,
} from "../schemas/stockTransfer.schema";

import * as stockTransferService from "../services/stockTransfer.service";

import { recordAudit } from "../lib/audit";

const getUserInfo = (req: Request) => {
  const user = req.authSession?.user;

  if (!user?.id || !req.organizationId) {
    throw new Error("Authentication or active organization is missing.");
  }

  return {
    userId: user.id,
    corporationId: req.organizationId,
  };
};

// POST /api/stock-transfers
export const createStockTransfer = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = createStockTransferSchema.parse(req.body);
    const { userId, corporationId } = getUserInfo(req);

    const transfer = await stockTransferService.createStockTransfer(
      data,
      corporationId,
      userId,
    );

    await recordAudit(req, {
      action: "CREATE",
      entity: "STOCK_TRANSFER",
      entityId: transfer.id,
      description: `Created stock transfer: ${transfer.id}`,
    });

    return res.status(201).json({
      message: "Stock transfer request created successfully.",
      transfer,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/stock-transfers
export const getAllStockTransfers = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = stockTransferQuerySchema.parse(req.query);
    const { userId, corporationId } = getUserInfo(req);

    const result = await stockTransferService.getAllStockTransfers(
      data,
      corporationId,
      userId,
    );

    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

// GET /api/stock-transfers/:id
export const getStockTransferById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = stockTransferIdSchema.parse(req.params);
    const { userId, corporationId } = getUserInfo(req);

    const transfer = await stockTransferService.getStockTransferById(
      id,
      corporationId,
      userId,
    );

    if (!transfer) {
      return res.status(404).json({
        message: "Stock transfer not found.",
      });
    }

    return res.status(200).json({ transfer });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/stock-transfers/:id/approve
export const approveStockTransfer = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = stockTransferIdSchema.parse(req.params);
    const { userId, corporationId } = getUserInfo(req);

    const transfer = await stockTransferService.approveStockTransfer(
      id,
      corporationId,
      userId,
    );

    if (!transfer) {
      return res.status(404).json({
        message: "Stock transfer not found after approval.",
      });
    }

    await recordAudit(req, {
      action: "APPROVE",
      entity: "STOCK_TRANSFER",
      entityId: transfer.id,
      description: `Approved stock transfer: ${transfer.id}`,
    });

    return res.status(200).json({
      message: "Stock transfer approved successfully.",
      transfer,
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/stock-transfers/:id/dispatch
export const dispatchStockTransfer = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = stockTransferIdSchema.parse(req.params);
    const { userId, corporationId } = getUserInfo(req);

    const transfer = await stockTransferService.dispatchStockTransfer(
      id,
      corporationId,
      userId,
    );

    await recordAudit(req, {
      action: "DISPATCH",
      entity: "STOCK_TRANSFER",
      entityId: transfer.id,
      description: `Dispatched stock transfer: ${transfer.id}`,
    });

    return res.status(200).json({
      message: "Stock transfer dispatched successfully.",
      transfer,
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/stock-transfers/:id/receive
export const receiveStockTransfer = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = stockTransferIdSchema.parse(req.params);
    const { userId, corporationId } = getUserInfo(req);

    const transfer = await stockTransferService.receiveStockTransfer(
      id,
      corporationId,
      userId,
    );

    await recordAudit(req, {
      action: "RECEIVE",
      entity: "STOCK_TRANSFER",
      entityId: transfer.id,
      description: `Received stock transfer: ${transfer.id}`,
    });

    return res.status(200).json({
      message: "Stock transfer received successfully.",
      transfer,
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/stock-transfers/:id/reject
export const rejectStockTransfer = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = stockTransferIdSchema.parse(req.params);
    const data = rejectStockTransferSchema.parse(req.body);
    const { userId, corporationId } = getUserInfo(req);

    const transfer = await stockTransferService.rejectStockTransfer(
      id,
      data,
      corporationId,
      userId,
    );

    if (!transfer) {
      return res.status(404).json({
        message: "Stock transfer not found after rejection.",
      });
    }

    await recordAudit(req, {
      action: "REJECT",
      entity: "STOCK_TRANSFER",
      entityId: transfer.id,
      description: `Rejected stock transfer: ${transfer.id}`,
    });

    return res.status(200).json({
      message: "Stock transfer rejected successfully.",
      transfer,
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/stock-transfers/:id/cancel
export const cancelStockTransfer = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = stockTransferIdSchema.parse(req.params);
    const { userId, corporationId } = getUserInfo(req);

    const transfer = await stockTransferService.cancelStockTransfer(
      id,
      corporationId,
      userId,
    );

    if (!transfer) {
      return res.status(404).json({
        message: "Stock transfer not found after cancellation.",
      });
    }

    await recordAudit(req, {
      action: "CANCEL",
      entity: "STOCK_TRANSFER",
      entityId: transfer.id,
      description: `Cancelled stock transfer: ${transfer.id}`,
    });

    return res.status(200).json({
      message: "Stock transfer cancelled successfully.",
      transfer,
    });
  } catch (error) {
    next(error);
  }
};
