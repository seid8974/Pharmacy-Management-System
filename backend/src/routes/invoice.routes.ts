import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";
import * as controller from "../controllers/invoice.controller";

const router = Router();

router.use(authenticate);

router.get("/", requirePermissions("VIEW_SALES"), controller.getInvoices);
router.get("/:id", requirePermissions("VIEW_SALES"), controller.getInvoiceById);

export default router;