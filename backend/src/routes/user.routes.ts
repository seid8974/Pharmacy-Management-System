import { Router } from "express";
import * as userController from "../controllers/user.controller";

import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

const router = Router();

router.use(authenticate);

router.post("/", requirePermissions("MANAGE_USERS"), userController.createUser);
router.get("/", requirePermissions("MANAGE_USERS"), userController.getAllUsers);
router.get(
  "/:id",
  requirePermissions("MANAGE_USERS"),
  userController.getUserById,
);
router.put(
  "/:id",
  requirePermissions("MANAGE_USERS"),
  userController.updateUser,
);
router.post(
  "/:id/roles",
  requirePermissions("MANAGE_ROLES"),
  userController.assignRole,
);

export default router;
