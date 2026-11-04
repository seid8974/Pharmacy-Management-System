
import { Router } from "express";
import * as categoryController from "../controllers/medicineCategory.controller";

const router = Router();

router.post("/", categoryController.createCategory);
router.get("/", categoryController.getAllCategories);
router.get("/corporation/:corporationId", categoryController.getCategoriesByCorporation);
router.get("/:id", categoryController.getCategoryById);
router.put("/:id", categoryController.updateCategory);
router.delete("/:id", categoryController.deleteCategory);

export default router;
