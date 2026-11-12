import { Router } from "express";
import * as medicineController from "../controllers/medicine.controller";

import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

const router = Router();

// Apply authentication middleware to all routes in this router
router.use(authenticate);

// Define routes for medicine management with appropriate permission checks
router.post(
  "/",
  requirePermissions("MANAGE_MEDICINES"),
  medicineController.createMedicine,
);
router.get(
  "/",
  requirePermissions("VIEW_MEDICINES"),
  medicineController.getAllMedicines,
);
router.get(
  "/:id",
  requirePermissions("VIEW_MEDICINES"),
  medicineController.getMedicineById,
);
router.put(
  "/:id",
  requirePermissions("MANAGE_MEDICINES"),
  medicineController.updateMedicine,
);
router.delete(
  "/:id",
  requirePermissions("MANAGE_MEDICINES"),
  medicineController.deleteMedicine,
);

export default router;
