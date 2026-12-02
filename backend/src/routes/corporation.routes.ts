
import { Router } from "express";

import * as corporationController from "../controllers/corporation.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

const router = Router();

// All endpoints require an authenticated session.
router.use(authenticate);

// ==========================================
// CORPORATION ROUTES
// ==========================================

// Get all corporations
router.get(
  "/",
  requirePermissions("MANAGE_CORPORATION"),
  corporationController.getAllCorporations
);

// Get corporation by ID
router.get(
  "/:id",
  requirePermissions("MANAGE_CORPORATION"),
  corporationController.getCorporationById
);

// Update corporation
router.put(
  "/:id",
  requirePermissions("MANAGE_CORPORATION"),
  corporationController.updateCorporation
);

router.patch(
  "/:id/deactivate",
  requirePermissions("MANAGE_CORPORATION"),
  corporationController.deactivateCorporation
);

export default router;
