import { Router } from "express";
import * as supplierController from "../controllers/supplier.controller";

import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

const router = Router();

router.use(authenticate);

// Create supplier
router.post(
  "/",
  requirePermissions("MANAGE_PURCHASES"),
  supplierController.createSupplier
);

// Get all suppliers
router.get(
  "/",
  requirePermissions("MANAGE_PURCHASES"),
  supplierController.getAllSuppliers
);

// Get supplier by ID
router.get(
  "/:id",
  requirePermissions("MANAGE_PURCHASES"),
  supplierController.getSupplierById
);

// Update supplier
router.put(
  "/:id",
  requirePermissions("MANAGE_PURCHASES"),
  supplierController.updateSupplier
);

// Deactivate supplier
router.delete(
  "/:id",
  requirePermissions("MANAGE_PURCHASES"),
  supplierController.deleteSupplier
);

export default router;