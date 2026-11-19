import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requireRoles } from "../middlewares/role.middleware";
import * as controller from "../controllers/payment.controller";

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

router.post("/sales/:saleId", controller.addPayment);
router.get("/sales/:saleId", controller.getSalePayments);

export default router;