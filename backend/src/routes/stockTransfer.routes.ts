
import { Router } from "express";

import {
  createStockTransfer,
  getAllStockTransfers,
  getStockTransferById,
  approveStockTransfer,
  dispatchStockTransfer,
  receiveStockTransfer,
  rejectStockTransfer,
  cancelStockTransfer,
} from "../controllers/stockTransfer.controller";

import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

const router = Router();

router.use(authenticate);

// Create and list transfers
router.post("/", requirePermissions("MANAGE_INVENTORY"), createStockTransfer);
router.get("/", requirePermissions("VIEW_INVENTORY"), getAllStockTransfers);

// Transfer actions
router.patch(
  "/:id/approve",
  requirePermissions("MANAGE_INVENTORY"),
  approveStockTransfer,
);
router.patch(
  "/:id/dispatch",
  requirePermissions("MANAGE_INVENTORY"),
  dispatchStockTransfer,
);
router.patch(
  "/:id/receive",
  requirePermissions("MANAGE_INVENTORY"),
  receiveStockTransfer,
);
router.patch(
  "/:id/reject",
  requirePermissions("MANAGE_INVENTORY"),
  rejectStockTransfer,
);
router.patch(
  "/:id/cancel",
  requirePermissions("MANAGE_INVENTORY"),
  cancelStockTransfer,
);

// Get one transfer
router.get("/:id", requirePermissions("VIEW_INVENTORY"), getStockTransferById);

export default router;
