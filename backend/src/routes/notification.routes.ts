
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import * as notificationController from "../controllers/notification.controller";

const router = Router();

router.use(authenticate);

router.get("/unread-count", notificationController.getUnreadCount);
router.get("/", notificationController.getMyNotifications);

router.patch("/read-all", notificationController.markAllAsRead);
router.patch("/:id/read", notificationController.markAsRead);

router.delete("/:id", notificationController.removeNotification);

export default router;
