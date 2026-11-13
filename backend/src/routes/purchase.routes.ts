import { Router } from "express";

import * as purchaseController from "../controllers/purchase.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

const router = Router();

// All purchase routes require authentication
router.use(authenticate);

// Create purchase
router.post(
  "/",
  requirePermissions("MANAGE_PURCHASES"),
  purchaseController.createPurchase,
);

// Get all purchases
router.get(
  "/",
  requirePermissions("MANAGE_PURCHASES"),
  purchaseController.getAllPurchases,
);

// Get purchase by ID
router.get(
  "/:id",
  requirePermissions("MANAGE_PURCHASES"),
  purchaseController.getPurchaseById,
);

// Update purchase
router.put(
  "/:id",
  requirePermissions("MANAGE_PURCHASES"),
  purchaseController.updatePurchase,
);

// Mark purchase as ordered
router.patch(
  "/:id/order",
  requirePermissions("MANAGE_PURCHASES"),
  purchaseController.orderPurchase,
);

// Receive medicines
router.patch(
  "/:id/receive",
  requirePermissions("MANAGE_PURCHASES"),
  purchaseController.receivePurchase,
);

// Record supplier payment
router.post(
  "/:id/payments",
  requirePermissions("MANAGE_PURCHASES"),
  purchaseController.createPurchasePayment,
);

// Cancel purchase
router.patch(
  "/:id/cancel",
  requirePermissions("MANAGE_PURCHASES"),
  purchaseController.cancelPurchase,
);

export default router;
