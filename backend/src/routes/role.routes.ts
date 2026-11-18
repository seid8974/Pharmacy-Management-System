import { Router } from "express";
import * as roleController from "../controllers/role.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

const router = Router();

router.use(authenticate);

router.get(
  "/permissions",
  requirePermissions("MANAGE_ROLES"),
  roleController.getAllPermissions,
);

router.get(
  "/",
  requirePermissions("MANAGE_ROLES"),
  roleController.getAllRoles,
);

router.get(
  "/:id",
  requirePermissions("MANAGE_ROLES"),
  roleController.getRoleById,
);

router.post(
  "/",
  requirePermissions("MANAGE_ROLES"),
  roleController.createRole,
);

router.patch(
  "/:id",
  requirePermissions("MANAGE_ROLES"),
  roleController.updateRole,
);

router.delete(
  "/:id",
  requirePermissions("MANAGE_ROLES"),
  roleController.deleteRole,
);

export default router;