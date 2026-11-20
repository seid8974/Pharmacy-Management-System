
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";
import * as auditLogController from "../controllers/audit-log.controller";

const router = Router();

router.use(authenticate);
router.use(requirePermissions("VIEW_AUDIT_LOGS"));

router.get("/", auditLogController.getAuditLogs);
router.get("/:id", auditLogController.getAuditLogById);

export default router;
