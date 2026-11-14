import { Router } from "express";

import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

import * as inventoryController from "../controllers/inventory.controller";

const router = Router();

router.use(authenticate);
router.use(requirePermissions("MANAGE_INVENTORY"));

// List inventory
router.get("/", inventoryController.getAllInventory);

// Low-stock inventory (keep before /:id)
router.get("/low-stock", inventoryController.getLowStockInventory);

// Inventory for a specific medicine
router.get("/medicine/:medicineId", inventoryController.getInventoryByMedicine);

// Get one inventory record
router.get("/:id", inventoryController.getInventoryById);

export default router;
