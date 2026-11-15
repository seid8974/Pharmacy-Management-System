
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
router.use(requirePermissions("MANAGE_INVENTORY"));

// Create and list transfers
router.post("/", createStockTransfer);
router.get("/", getAllStockTransfers);

// Transfer actions
router.patch("/:id/approve", approveStockTransfer);
router.patch("/:id/dispatch", dispatchStockTransfer);
router.patch("/:id/receive", receiveStockTransfer);
router.patch("/:id/reject", rejectStockTransfer);
router.patch("/:id/cancel", cancelStockTransfer);

// Get one transfer
router.get("/:id", getStockTransferById);

export default router;
