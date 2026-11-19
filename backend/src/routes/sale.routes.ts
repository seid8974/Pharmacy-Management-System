import { Router } from "express";

import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

import * as controller from "../controllers/sale.controller";

const router = Router();

router.use(authenticate);
router.use(requirePermissions("MANAGE_SALES"));

router.post("/", controller.createSale);
router.get("/", controller.getSales);
router.get("/:id", controller.getSaleById);

export default router;
