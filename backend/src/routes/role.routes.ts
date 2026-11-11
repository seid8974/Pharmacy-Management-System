import { Router } from "express";
import * as roleController from "../controllers/role.controller";

import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

const router = Router();

// Apply authentication middleware to all routes in this router
router.use(authenticate);

router.get("/", requirePermissions("MANAGE_ROLES"), roleController.getAllRoles);
router.get(
  "/permissions",
  requirePermissions("MANAGE_ROLES"),
  roleController.getAllPermissions,
);
router.get(
  "/:id",
  requirePermissions("MANAGE_ROLES"),
  roleController.getRoleById,
);

export default router;
