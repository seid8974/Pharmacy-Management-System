import type { Request, Response, NextFunction } from "express";

import {
  createPurchaseSchema,
  updatePurchaseSchema,
  receivePurchaseSchema,
  createPurchasePaymentSchema,
} from "../schemas/purchase.schema";

import {
  createPurchase as createPurchaseService,
  getAllPurchases as getAllPurchasesService,
  getPurchaseById as getPurchaseByIdService,
  updatePurchase as updatePurchaseService,
  orderPurchase as orderPurchaseService,
  receivePurchase as receivePurchaseService,
  createPurchasePayment as createPurchasePaymentService,
  cancelPurchase as cancelPurchaseService,
} from "../services/purchase.service";

import { recordAudit } from "../lib/audit";

// Get authenticated user's identity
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

// Create purchase
export const createPurchase = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = createPurchaseSchema.parse(req.body);
    const { userId, corporationId } = getUserInfo(req);

    const purchase = await createPurchaseService(data, corporationId, userId);

    await recordAudit(req, {
      action: "CREATE",
      entity: "PURCHASE",
      entityId: purchase.id,
      description: `Created purchase: ${purchase.id}`,
    });

    return res.status(201).json({
      message: "Purchase created successfully.",
      purchase,
    });
  } catch (error) {
    next(error);
  }
};

// Get all purchases
export const getAllPurchases = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { userId, corporationId } = getUserInfo(req);

    const purchases = await getAllPurchasesService(corporationId, userId);

    return res.status(200).json({
      purchases,
    });
  } catch (error) {
    next(error);
  }
};

// Get purchase by ID
export const getPurchaseById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { userId, corporationId } = getUserInfo(req);

    const purchase = await getPurchaseByIdService(
      req.params.id as string,
      corporationId,
      userId,
    );

    return res.status(200).json({
      purchase,
    });
  } catch (error) {
    next(error);
  }
};

// Update purchase
export const updatePurchase = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = updatePurchaseSchema.parse(req.body);
    const { userId, corporationId } = getUserInfo(req);

    const purchase = await updatePurchaseService(
      req.params.id as string,
      data,
      corporationId,
      userId,
    );

    await recordAudit(req, {
      action: "UPDATE",
      entity: "PURCHASE",
      entityId: purchase.id,
      description: `Updated purchase: ${purchase.id}`,
    });

    return res.status(200).json({
      message: "Purchase updated successfully.",
      purchase,
    });
  } catch (error) {
    next(error);
  }
};

// Mark purchase as ordered
export const orderPurchase = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { userId, corporationId } = getUserInfo(req);

    const purchase = await orderPurchaseService(
      req.params.id as string,
      corporationId,
      userId,
    );

    await recordAudit(req, {
      action: "ORDER",
      entity: "PURCHASE",
      entityId: purchase.id,
      description: `Ordered purchase: ${purchase.id}`,
    });

    return res.status(200).json({
      message: "Purchase ordered successfully.",
      purchase,
    });
  } catch (error) {
    next(error);
  }
};

// Receive medicines
export const receivePurchase = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = receivePurchaseSchema.parse(req.body);
    const { userId, corporationId } = getUserInfo(req);

    const purchase = await receivePurchaseService(
      req.params.id as string,
      data,
      corporationId,
      userId,
    );

    await recordAudit(req, {
      action: "RECEIVE",
      entity: "PURCHASE",
      entityId: purchase.id,
      description: `Received medicines for purchase: ${purchase.id}`,
    });

    return res.status(200).json({
      message: "Medicines received successfully.",
      purchase,
    });
  } catch (error) {
    next(error);
  }
};

// Record supplier payment
export const createPurchasePayment = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = createPurchasePaymentSchema.parse(req.body);
    const { userId, corporationId } = getUserInfo(req);

    const payment = await createPurchasePaymentService(
      req.params.id as string,
      data,
      corporationId,
      userId,
    );

    await recordAudit(req, {
      action: "PAYMENT",
      entity: "PURCHASE_PAYMENT",
      entityId: payment.id,
      description: `Recorded supplier payment for purchase ${req.params.id}`,
    });

    return res.status(201).json({
      message: "Supplier payment recorded successfully.",
      payment,
    });
  } catch (error) {
    next(error);
  }
};

// Cancel purchase
export const cancelPurchase = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { userId, corporationId } = getUserInfo(req);

    const purchase = await cancelPurchaseService(
      req.params.id as string,
      corporationId,
      userId,
    );

    await recordAudit(req, {
      action: "CANCEL",
      entity: "PURCHASE",
      entityId: purchase.id,
      description: `Cancelled purchase: ${purchase.id}`,
    });

    return res.status(200).json({
      message: "Purchase cancelled successfully.",
      purchase,
    });
  } catch (error) {
    next(error);
  }
};
