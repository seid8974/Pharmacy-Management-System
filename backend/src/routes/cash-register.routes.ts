
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requireRoles } from "../middlewares/role.middleware";
import * as controller from "../controllers/cash-register.controller";

const router = Router();

router.use(authenticate);

router.use(
  requireRoles(
    "HQ_ADMIN",
    "BRANCH_MANAGER",
    "CASHIER",
  ),
);

// Register management
router.post(
  "/",
  requireRoles("HQ_ADMIN", "BRANCH_MANAGER"),
  controller.createCashRegister,
);

router.get("/", controller.getCashRegisters);

router.get("/sessions", controller.getCashSessions);

router.get(
  "/sessions/:sessionId",
  controller.getCashSessionById,
);

router.get("/:id", controller.getCashRegisterById);

router.patch(
  "/:id",
  requireRoles("HQ_ADMIN", "BRANCH_MANAGER"),
  controller.updateCashRegister,
);

// Session management
router.post(
  "/:registerId/sessions",
  controller.openCashSession,
);

router.post(
  "/sessions/:sessionId/movements",
  controller.createCashMovement,
);

router.post(
  "/sessions/:sessionId/close",
  controller.closeCashSession,
);

export default router;
