import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { getCurrentMembershipPermissions } from "../controllers/membership-permission.controller";

const router = Router();
router.get("/me/permissions", authenticate, getCurrentMembershipPermissions);

export default router;
