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

// // Create corporation
// router.post("/", corporationController.createCorporation);

// Get all corporations
router.get(
  "/",
  requirePermissions("MANAGE_CORPORATION"),
  corporationController.getAllCorporations,
);

// Get corporation by ID
router.get(
  "/:id",
  requirePermissions("MANAGE_CORPORATION"),
  corporationController.getCorporationById,
);

// Update corporation
router.put(
  "/:id",
  requirePermissions("MANAGE_CORPORATION"),
  corporationController.updateCorporation,
);

// // Delete corporation
// router.delete("/:id", requirePermissions("MANAGE_CORPORATION"), corporationController.deleteCorporation);

// ==========================================
// BRANCH ROUTES
// ==========================================

// Create branch
router.post(
  "/branches",
  requirePermissions("MANAGE_BRANCHES"),
  corporationController.createBranch,
);

// Get branches by corporation
router.get(
  "/:corporationId/branches",
  requirePermissions("MANAGE_BRANCHES"),
  corporationController.getBranchesByCorporation,
);

// Get branch by ID
router.get(
  "/:corporationId/branches/:id",
  requirePermissions("MANAGE_BRANCHES"),
  corporationController.getBranchById,
);

// Update branch
router.put(
  "/:corporationId/branches/:id",
  requirePermissions("MANAGE_BRANCHES"),
  corporationController.updateBranch,
);

// Activate/deactivate branch
router.patch(
  "/:corporationId/branches/:id/status",
  requirePermissions("MANAGE_BRANCHES"),
  corporationController.updateBranchStatus,
);

export default router;
