import { Router } from "express";
import * as roleController from "../controllers/role.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";
import { requireRoles } from "../middlewares/role.middleware";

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
  requireRoles("HQ_ADMIN"),
  requirePermissions("MANAGE_ROLES"),
  roleController.createRole,
);

router.patch(
  "/:id",
  requireRoles("HQ_ADMIN"),
  requirePermissions("MANAGE_ROLES"),
  roleController.updateRole,
);

router.delete(
  "/:id",
  requireRoles("HQ_ADMIN"),
  requirePermissions("MANAGE_ROLES"),
  roleController.deleteRole,
);

export default router;