
import { Router } from "express";

import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

import * as stockAdjustmentController from "../controllers/stockAdjustment.controller";

const router = Router();

router.use(authenticate);
router.use(requirePermissions("MANAGE_INVENTORY"));

// Create an adjustment
router.post("/", stockAdjustmentController.createStockAdjustment);

// List adjustments
router.get("/", stockAdjustmentController.getAllStockAdjustments);

// Get one adjustment
router.get("/:id", stockAdjustmentController.getStockAdjustmentById);

export default router;
