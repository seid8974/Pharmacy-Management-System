import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";
import { requireRoles } from "../middlewares/role.middleware";
import * as controller from "../controllers/sale-return.controller";

const router = Router();

router.use(authenticate);

router.post(
  "/sales/:saleId",
  requirePermissions("MANAGE_SALES"),
  controller.createSaleReturn,
);

router.get("/", requirePermissions("VIEW_SALES"), controller.getSaleReturns);

router.get(
  "/:id",
  requirePermissions("VIEW_SALES"),
  controller.getSaleReturnById,
);

router.patch(
  "/:id/approve",
  requireRoles("HQ_ADMIN", "BRANCH_MANAGER"),
  requirePermissions("MANAGE_SALES"),
  controller.approveSaleReturn,
);

router.patch(
  "/:id/reject",
  requireRoles("HQ_ADMIN", "BRANCH_MANAGER"),
  requirePermissions("MANAGE_SALES"),
  controller.rejectSaleReturn,
);

router.post(
  "/:id/complete",
  requireRoles("HQ_ADMIN", "BRANCH_MANAGER"),
  requirePermissions("MANAGE_SALES"),
  controller.completeSaleReturn,
);

export default router;
