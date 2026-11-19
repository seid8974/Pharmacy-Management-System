import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requireRoles } from "../middlewares/role.middleware";
import * as controller from "../controllers/invoice.controller";

const router = Router();

router.use(authenticate);

router.use(
  requireRoles(
    "HQ_ADMIN",
    "BRANCH_MANAGER",
    "PHARMACIST",
    "CASHIER",
  ),
);

router.get("/", controller.getInvoices);
router.get("/:id", controller.getInvoiceById);

export default router;