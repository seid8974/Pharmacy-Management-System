import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requireRoles } from "../middlewares/role.middleware";
import * as customerController from "../controllers/customer.controller";

const router = Router();

router.use(authenticate);

// Staff who handle customers and pharmacy sales.
router.use(requireRoles("HQ_ADMIN", "BRANCH_MANAGER", "PHARMACIST", "CASHIER"));

router.get("/", customerController.getCustomers);
router.get("/:id", customerController.getCustomerById);

router.post("/", customerController.createCustomer);
router.put("/:id", customerController.updateCustomer);
router.patch("/:id/deactivate", customerController.deactivateCustomer);

export default router;
