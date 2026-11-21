import { Router } from "express";

import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

import * as controller from "../controllers/report.controller";

const router = Router();

router.use(authenticate);
router.use(requirePermissions("VIEW_REPORTS"));

router.get("/dashboard", controller.getDashboardReport);
router.get("/sales", controller.getSalesReport);
router.get("/purchases", controller.getPurchasesReport);
router.get("/profit-loss", controller.getProfitLossReport);
router.get("/inventory", controller.getInventoryReport);
router.get("/best-selling", controller.getBestSellingMedicines);
router.get("/sales-trends", controller.getSalesTrends);

export default router;