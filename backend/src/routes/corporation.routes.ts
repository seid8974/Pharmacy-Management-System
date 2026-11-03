
import { Router } from "express";

import * as corporationController from "../controllers/corporation.controller";

const router = Router();

// ==========================================
// CORPORATION ROUTES
// ==========================================

// Create corporation
router.post(
  "/",
  corporationController.createCorporation
);

// Get all corporations
router.get(
  "/",
  corporationController.getAllCorporations
);

// Get corporation by ID
router.get(
  "/:id",
  corporationController.getCorporationById
);

// Update corporation
router.put(
  "/:id",
  corporationController.updateCorporation
);

// Delete corporation
router.delete(
  "/:id",
  corporationController.deleteCorporation
);

// ==========================================
// BRANCH ROUTES
// ==========================================

// Create branch
router.post(
  "/branches",
  corporationController.createBranch
);

// Get branches by corporation
router.get(
  "/:corporationId/branches",
  corporationController.getBranchesByCorporation
);

// Get branch by ID
router.get(
  "/branches/:id",
  corporationController.getBranchById
);

// Update branch
router.put(
  "/branches/:id",
  corporationController.updateBranch
);

// Activate/deactivate branch
router.patch(
  "/branches/:id/status",
  corporationController.updateBranchStatus
);

export default router;
