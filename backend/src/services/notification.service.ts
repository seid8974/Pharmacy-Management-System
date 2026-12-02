import { NotificationPriority, NotificationType, Prisma } from "@prisma/client";
import prisma from "../config/prisma";

type CreateNotificationInput = {
  userId: string;
  corporationId: string;
  branchId?: string;
  title: string;
  message: string;
  type: NotificationType;
  priority?: NotificationPriority;
  referenceId?: string;
  referenceType?: string;
};

const getBranchFilter = (
  branchId: string | undefined,
  isHQAdmin: boolean,
): Prisma.NotificationWhereInput => {
  if (isHQAdmin) {
    return {};
  }

  if (!branchId) {
    throw new Error("Your account is not assigned to a branch.");
  }

  return {
    OR: [{ branchId: null }, { branchId }],
  };
};

/**
 * Internal helper for other modules to create notifications.
 * The recipient must be a member of the specified organization.
 */
export const createNotification = async (data: CreateNotificationInput) => {
  const member = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId: data.corporationId,
        userId: data.userId,
      },
    },
    select: {
      id: true,
      branchId: true,
    },
  });

  if (!member) {
    throw new Error(
      "Notification recipient is not a member of this organization.",
    );
  }

  let branchId = data.branchId ?? member.branchId ?? undefined;

  if (branchId) {
    const branch = await prisma.branch.findFirst({
      where: {
        id: branchId,
        corporationId: data.corporationId,
        isActive: true,
      },
      select: { id: true },
    });

    if (!branch) {
      throw new Error("Invalid or inactive notification branch.");
    }
  }

  return prisma.notification.create({
    data: {
      title: data.title,
      message: data.message,
      type: data.type,
      priority: data.priority ?? NotificationPriority.NORMAL,
      referenceId: data.referenceId ?? null,
      referenceType: data.referenceType ?? null,
      userId: data.userId,
      corporationId: data.corporationId,
      branchId: branchId ?? null,
    },
  });
};

/**
 * Get the authenticated user's notifications.
 */
export const getMyNotifications = async (
  userId: string,
  corporationId: string,
  options: {
    page: number;
    limit: number;
    isRead?: boolean;
    type?: NotificationType;
    branchId?: string;
    isHQAdmin: boolean;
  },
) => {
  const where: Prisma.NotificationWhereInput = {
    userId,
    corporationId,
    ...(options.isRead !== undefined && {
      isRead: options.isRead,
    }),
    ...(options.type !== undefined && {
      type: options.type,
    }),
    ...getBranchFilter(options.branchId, options.isHQAdmin),
  };

  const [notifications, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (options.page - 1) * options.limit,
      take: options.limit,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({
      where: {
        userId,
        corporationId,
        isRead: false,
        ...getBranchFilter(options.branchId, options.isHQAdmin),
      },
    }),
  ]);

  return {
    notifications,
    pagination: {
      page: options.page,
      limit: options.limit,
      total,
      totalPages: Math.ceil(total / options.limit),
    },
    unreadCount,
  };
};

/**
 * Get unread notification count.
 */
export const getUnreadNotificationCount = async (
  userId: string,
  corporationId: string,
  branchId?: string,
  isHQAdmin = false,
) => {
  return prisma.notification.count({
    where: {
      userId,
      corporationId,
      isRead: false,
      ...getBranchFilter(branchId, isHQAdmin),
    },
  });
};

/**
 * Mark one of the authenticated user's notifications as read.
 */
export const markNotificationAsRead = async (
  id: string,
  userId: string,
  corporationId: string,
  branchId?: string,
  isHQAdmin = false,
) => {
  const branchFilter = getBranchFilter(branchId, isHQAdmin);
  const result = await prisma.notification.updateMany({
    where: {
      id,
      userId,
      corporationId,
      isRead: false,
      ...branchFilter,
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });

  if (result.count === 0) {
    const notification = await prisma.notification.findFirst({
      where: { id, userId, corporationId, ...branchFilter },
      select: { id: true, isRead: true },
    });

    if (!notification) {
      throw new Error("Notification not found.");
    }

    return notification;
  }

  return prisma.notification.findFirstOrThrow({
    where: { id, userId, corporationId, ...branchFilter },
  });
};

/**
 * Mark all of the authenticated user's notifications as read.
 */
export const markAllNotificationsAsRead = async (
  userId: string,
  corporationId: string,
  branchId?: string,
  isHQAdmin = false,
) => {
  return prisma.notification.updateMany({
    where: {
      userId,
      corporationId,
      isRead: false,
      ...getBranchFilter(branchId, isHQAdmin),
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });
};

/**
 * Delete one of the authenticated user's notifications.
 */
export const deleteNotification = async (
  id: string,
  userId: string,
  corporationId: string,
  branchId?: string,
  isHQAdmin = false,
) => {
  const result = await prisma.notification.deleteMany({
    where: {
      id,
      userId,
      corporationId,
      ...getBranchFilter(branchId, isHQAdmin),
    },
  });

  if (result.count === 0) {
    throw new Error("Notification not found.");
  }

  return { message: "Notification deleted successfully." };
};
