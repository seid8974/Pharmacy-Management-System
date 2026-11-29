import { Request, Response } from "express";
import { NotificationType } from "@prisma/client";
import prisma from "../config/prisma";
import * as notificationService from "../services/notification.service";

const getBranchScope = async (req: Request) => {
  const member = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId: req.organizationId!,
        userId: req.authSession!.user.id,
      },
    },
    include: {
      memberRoles: {
        where: {
          roleDefinition: {
            organizationId: req.organizationId!,
          },
        },
        include: {
          roleDefinition: true,
        },
      },
    },
  });

  if (!member) {
    throw new Error("Organization membership not found.");
  }

  const roles = [
    member.role,
    ...member.memberRoles.map((item) => item.roleDefinition.name),
  ];

  const isHQAdmin = roles.includes("HQ_ADMIN");

  if (isHQAdmin) {
    return {
      isHQAdmin: true,
      branchId: undefined,
    };
  }

  if (!req.memberBranchId) {
    throw new Error("Your account is not assigned to a branch.");
  }

  return {
    isHQAdmin: false,
    branchId: req.memberBranchId,
  };
};

const getUserId = (req: Request): string => {
  const userId = req.authSession?.user.id;

  if (!userId) {
    throw new Error("Authenticated user not found.");
  }

  return userId;
};

const getParam = (value: string | string[] | undefined): string => {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("Invalid route parameter.");
  }

  return value;
};

const getPositiveNumber = (
  value: unknown,
  defaultValue: number,
  maximum: number,
) => {
  const parsed = Number(value ?? defaultValue);

  if (!Number.isInteger(parsed) || parsed < 1) {
    return defaultValue;
  }

  return Math.min(parsed, maximum);
};

/**
 * GET /api/notifications
 */
export const getMyNotifications = async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { isHQAdmin, branchId } = await getBranchScope(req);

    const page = getPositiveNumber(req.query.page, 1, 1000000);
    const limit = getPositiveNumber(req.query.limit, 10, 100);

    let isRead: boolean | undefined;

    if (req.query.isRead !== undefined) {
      if (req.query.isRead !== "true" && req.query.isRead !== "false") {
        return res.status(400).json({
          message: "isRead must be true or false.",
        });
      }

      isRead = req.query.isRead === "true";
    }

    let type: NotificationType | undefined;

    if (req.query.type !== undefined) {
      if (
        typeof req.query.type !== "string" ||
        !Object.values(NotificationType).includes(
          req.query.type as NotificationType,
        )
      ) {
        return res.status(400).json({
          message: "Invalid notification type.",
        });
      }

      type = req.query.type as NotificationType;
    }

    const result = await notificationService.getMyNotifications(
      userId,
      req.organizationId!,
      {
        page,
        limit,
        ...(isRead !== undefined && { isRead }),
        ...(type !== undefined && { type }),
        ...(branchId !== undefined && { branchId }),
        isHQAdmin,
      },
    );

    return res.status(200).json({
      message: "Notifications retrieved successfully.",
      ...result,
    });
  } catch (error) {
    return res.status(400).json({
      message:
        error instanceof Error
          ? error.message
          : "Failed to retrieve notifications.",
    });
  }
};

/**
 * GET /api/notifications/unread-count
 */
export const getUnreadCount = async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { isHQAdmin, branchId } = await getBranchScope(req);

    const count = await notificationService.getUnreadNotificationCount(
      userId,
      req.organizationId!,
      branchId,
      isHQAdmin,
    );

    return res.status(200).json({
      message: "Unread notification count retrieved successfully.",
      unreadCount: count,
    });
  } catch (error) {
    return res.status(400).json({
      message:
        error instanceof Error
          ? error.message
          : "Failed to retrieve unread count.",
    });
  }
};

/**
 * PATCH /api/notifications/read-all
 */
export const markAllAsRead = async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { isHQAdmin, branchId } = await getBranchScope(req);

    const result = await notificationService.markAllNotificationsAsRead(
      userId,
      req.organizationId!,
      branchId,
      isHQAdmin,
    );

    return res.status(200).json({
      message: "All notifications marked as read.",
      updatedCount: result.count,
    });
  } catch (error) {
    return res.status(400).json({
      message:
        error instanceof Error
          ? error.message
          : "Failed to update notifications.",
    });
  }
};

/**
 * PATCH /api/notifications/:id/read
 */
export const markAsRead = async (req: Request, res: Response) => {
  try {
    const result = await notificationService.markNotificationAsRead(
      getParam(req.params.id),
      getUserId(req),
      req.organizationId!,
    );

    return res.status(200).json({
      message: "Notification marked as read.",
      notification: result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update notification.";

    return res.status(message === "Notification not found." ? 404 : 400).json({
      message,
    });
  }
};

/**
 * DELETE /api/notifications/:id
 */
export const removeNotification = async (req: Request, res: Response) => {
  try {
    const result = await notificationService.deleteNotification(
      getParam(req.params.id),
      getUserId(req),
      req.organizationId!,
    );

    return res.status(200).json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete notification.";

    return res.status(message === "Notification not found." ? 404 : 400).json({
      message,
    });
  }
};
