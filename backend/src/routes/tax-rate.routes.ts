import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";
import * as controller from "../controllers/tax-rate.controller";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  requirePermissions("VIEW_TAX_RATES"),
  controller.getTaxRates,
);

router.get(
  "/:id",
  requirePermissions("VIEW_TAX_RATES"),
  controller.getTaxRateById,
);

router.post(
  "/",
  requirePermissions("MANAGE_TAX_RATES"),
  controller.createTaxRate,
);

router.patch(
  "/:id",
  requirePermissions("MANAGE_TAX_RATES"),
  controller.updateTaxRate,
);

router.patch(
  "/:id/default",
  requirePermissions("MANAGE_TAX_RATES"),
  controller.setDefaultTaxRate,
);

router.patch(
  "/:id/status",
  requirePermissions("MANAGE_TAX_RATES"),
  controller.updateTaxRateStatus,
);

export default router;