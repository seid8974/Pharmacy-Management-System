import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";
import * as controller from "../controllers/sale-return.controller";

const router = Router();

router.use(authenticate);
router.use(requirePermissions("MANAGE_SALES"));

router.post("/sales/:saleId", controller.createSaleReturn);

router.get("/", controller.getSaleReturns);

router.get("/:id", controller.getSaleReturnById);

router.patch("/:id/approve", controller.approveSaleReturn);

router.patch("/:id/reject", controller.rejectSaleReturn);

router.post("/:id/complete", controller.completeSaleReturn);

export default router;
