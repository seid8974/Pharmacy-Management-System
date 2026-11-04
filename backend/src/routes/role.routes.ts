
import { Router } from "express";
import * as roleController from "../controllers/role.controller";

const router = Router();

router.get("/", roleController.getAllRoles);
router.get("/permissions", roleController.getAllPermissions);
router.get("/:id", roleController.getRoleById);

export default router;
