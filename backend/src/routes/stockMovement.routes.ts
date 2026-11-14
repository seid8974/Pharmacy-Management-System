import { Router } from "express";

import * as stockMovementController from "../controllers/stockMovement.controller";

import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

const router = Router();

router.use(authenticate);
router.use(requirePermissions("MANAGE_INVENTORY"));

// List stock movement history
router.get("/", stockMovementController.getAllStockMovements);

// History for a specific medicine
router.get(
  "/medicine/:medicineId",
  stockMovementController.getStockMovementsByMedicine,
);

// Get one stock movement
router.get("/:id", stockMovementController.getStockMovementById);

export default router;
