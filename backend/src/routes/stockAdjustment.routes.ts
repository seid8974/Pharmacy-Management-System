
import { Router } from "express";

import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

import * as stockAdjustmentController from "../controllers/stockAdjustment.controller";

const router = Router();

router.use(authenticate);

// Create an adjustment
router.post(
  "/",
  requirePermissions("MANAGE_INVENTORY"),
  stockAdjustmentController.createStockAdjustment,
);

// List adjustments
router.get(
  "/",
  requirePermissions("VIEW_INVENTORY"),
  stockAdjustmentController.getAllStockAdjustments,
);

// Get one adjustment
router.get(
  "/:id",
  requirePermissions("VIEW_INVENTORY"),
  stockAdjustmentController.getStockAdjustmentById,
);

export default router;
