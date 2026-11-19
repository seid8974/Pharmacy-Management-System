import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requireRoles } from "../middlewares/role.middleware";
import * as controller from "../controllers/sale.controller";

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

router.post("/", controller.createSale);
router.get("/", controller.getSales);
router.get("/:id", controller.getSaleById);

export default router;