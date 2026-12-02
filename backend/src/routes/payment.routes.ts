import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";
import * as controller from "../controllers/payment.controller";

const router = Router();

router.use(authenticate);

router.post(
  "/sales/:saleId",
  requirePermissions("MANAGE_SALES"),
  controller.addPayment,
);
router.get(
  "/sales/:saleId",
  requirePermissions("VIEW_SALES"),
  controller.getSalePayments,
);

export default router;