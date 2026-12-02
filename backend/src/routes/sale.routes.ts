import { Router } from "express";

import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

import * as controller from "../controllers/sale.controller";

const router = Router();

router.use(authenticate);

router.post("/", requirePermissions("MANAGE_SALES"), controller.createSale);
router.get("/", requirePermissions("VIEW_SALES"), controller.getSales);
router.get("/:id", requirePermissions("VIEW_SALES"), controller.getSaleById);

export default router;
