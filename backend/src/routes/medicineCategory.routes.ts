import { Router } from "express";
import {
  createCategory,
  getAllCategories,
  getCategoriesByCorporation,
  getCategoryById,
  updateCategory,
  deleteCategory,
} from "../controllers/medicineCategory.controller";

import { authenticate } from "../middlewares/auth.middleware";
import { requirePermissions } from "../middlewares/permission.middleware";

const router = Router();

// Apply authentication middleware to all routes in this router
router.use(authenticate);

// Define routes for medicine category management with appropriate permission checks
router.post("/", requirePermissions("MANAGE_MEDICINES"), createCategory);
router.get("/", requirePermissions("VIEW_MEDICINES"), getAllCategories);
router.get(
  "/corporation/:corporationId",
  requirePermissions("VIEW_MEDICINES"),
  getCategoriesByCorporation,
);
router.get("/:id", requirePermissions("VIEW_MEDICINES"), getCategoryById);
router.put("/:id", requirePermissions("MANAGE_MEDICINES"), updateCategory);
router.delete("/:id", requirePermissions("MANAGE_MEDICINES"), deleteCategory);

export default router;
