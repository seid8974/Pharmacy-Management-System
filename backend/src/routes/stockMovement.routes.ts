import { Router } from "express";

import * as stockMovementController from "../controllers/stockMovement.controller";

import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

const router = Router();

router.use(authenticate);

// List stock movement history
router.get(
  "/",
  requirePermissions("VIEW_INVENTORY"),
  stockMovementController.getAllStockMovements,
);

// History for a specific medicine
router.get(
  "/medicine/:medicineId",
  requirePermissions("VIEW_INVENTORY"),
  stockMovementController.getStockMovementsByMedicine,
);

// Get one stock movement
router.get(
  "/:id",
  requirePermissions("VIEW_INVENTORY"),
  stockMovementController.getStockMovementById,
);

export default router;
