import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requireRoles } from "../middlewares/role.middleware";
import * as branchController from "../controllers/branch.controller";

const router = Router();

router.use(authenticate);

// HQ_ADMIN and BRANCH_MANAGER can view branches.
// BRANCH_MANAGER is restricted to their assigned branch in the controller.
router.get(
  "/",
  requireRoles("HQ_ADMIN", "BRANCH_MANAGER"),
  branchController.getBranches
);

router.get(
  "/:id",
  requireRoles("HQ_ADMIN", "BRANCH_MANAGER"),
  branchController.getBranchById
);

// Only HQ_ADMIN can create, update, activate, or deactivate branches.
router.post(
  "/",
  requireRoles("HQ_ADMIN"),
  branchController.createBranch
);

router.put(
  "/:id",
  requireRoles("HQ_ADMIN"),
  branchController.updateBranch
);

router.patch(
  "/:id/status",
  requireRoles("HQ_ADMIN"),
  branchController.updateBranchStatus
);

export default router;