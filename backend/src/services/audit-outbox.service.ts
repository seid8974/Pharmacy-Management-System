import { Prisma } from "@prisma/client";
import prisma from "../config/prisma";
import { createAuditLog } from "./audit-log.service";

export type AuditActorType = "HUMAN" | "SYSTEM";
export type AuditOutboxStatus =
  | "PENDING"
  | "PROCESSING"
  | "RETRY"
  | "DELIVERED"
  | "FAILED";
export type AuditOutboxClient = Pick<Prisma.TransactionClient, "auditOutbox">;

const MAX_ATTEMPTS = 8;

export type AuditOutboxEvent = {
  eventId: string;
  corporationId: string;
  branchId?: string;
  actorId?: string;
  actorType: AuditActorType;
  systemActor?: string;
  action: string;
  entity: string;
  entityId?: string;
  description?: string;
  metadata: Prisma.InputJsonObject;
  ipAddress?: string;
  userAgent?: string;
};

const isRetryable = (error: unknown): boolean => {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return false;
  }

  const { code } = error;
  return (
    typeof code === "string" &&
    ["P1001", "P1002", "P2024", "P2034"].includes(code)
  );
};

export const enqueueAuditOutbox = async (
  event: AuditOutboxEvent,
  client?: AuditOutboxClient,
  entityId?: string,
  branchId?: string | null,
): Promise<void> => {
  const db = client ?? prisma;
  const resolvedEntityId = entityId ?? event.entityId;
  const resolvedBranchId = branchId === undefined ? event.branchId : branchId;
  const data = {
    eventId: event.eventId,
    corporationId: event.corporationId,
    ...(resolvedBranchId ? { branchId: resolvedBranchId } : {}),
    ...(event.actorId ? { actorId: event.actorId } : {}),
    actorType: event.actorType,
    ...(event.systemActor ? { systemActor: event.systemActor } : {}),
    action: event.action,
    entity: event.entity,
    ...(resolvedEntityId ? { entityId: resolvedEntityId } : {}),
    ...(event.description ? { description: event.description } : {}),
    metadata: event.metadata,
    ...(event.ipAddress ? { ipAddress: event.ipAddress } : {}),
    ...(event.userAgent ? { userAgent: event.userAgent } : {}),
  };

  if (client) {
    await db.auditOutbox.upsert({
      where: { eventId: event.eventId },
      create: data,
      update: {},
    });
    return;
  }

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await db.auditOutbox.upsert({
        where: { eventId: event.eventId },
        create: data,
        update: {},
      });
      return;
    } catch (error) {
      if (!isRetryable(error) || attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50 * 2 ** (attempt - 1)));
    }
  }
};

export const safeAuditErrorCode = (error: unknown): string => {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    /^[A-Z0-9_]{1,50}$/.test(error.code)
  ) {
    return error.code;
  }

  if (error instanceof Error && /^[A-Za-z0-9_]{1,50}$/.test(error.name)) {
    return error.name;
  }

  return "UNKNOWN";
};

const retryDelay = (attempt: number): number =>
  Math.min(60 * 60 * 1000, 1000 * 2 ** Math.min(attempt, 12));

export type ProcessAuditOutboxResult = {
  claimed: number;
  delivered: number;
  retried: number;
  failed: number;
};

export const processAuditOutbox = async (
  batchSize = 100,
): Promise<ProcessAuditOutboxResult> => {
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 500) {
    throw new Error("Audit outbox batch size must be between 1 and 500.");
  }

  const now = new Date();
  const staleProcessingBefore = new Date(now.getTime() - 5 * 60 * 1000);
  const candidates = await prisma.auditOutbox.findMany({
    where: {
      OR: [
        {
          status: { in: ["PENDING", "RETRY"] },
          nextAttemptAt: { lte: now },
        },
        {
          status: "PROCESSING",
          processingAt: { lt: staleProcessingBefore },
        },
      ],
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: batchSize,
  });

  const result: ProcessAuditOutboxResult = {
    claimed: 0,
    delivered: 0,
    retried: 0,
    failed: 0,
  };

  for (const candidate of candidates) {
    const claimTime = new Date();
    const candidateClaimWhere: Prisma.AuditOutboxWhereInput = {
      id: candidate.id,
      status: candidate.status,
      ...(candidate.status === "PROCESSING"
        ? { processingAt: candidate.processingAt }
        : { nextAttemptAt: { lte: claimTime } }),
    };

    if (candidate.attemptCount >= MAX_ATTEMPTS) {
      const exhausted = await prisma.auditOutbox.updateMany({
        where: {
          ...candidateClaimWhere,
          attemptCount: { gte: MAX_ATTEMPTS },
        },
        data: {
          status: "FAILED",
          processingAt: null,
          failedAt: new Date(),
          lastError: "MAX_ATTEMPTS_EXCEEDED",
        },
      });

      if (exhausted.count === 1) result.failed += 1;
      continue;
    }

    const claim = await prisma.auditOutbox.updateMany({
      where: {
        ...candidateClaimWhere,
        attemptCount: { lt: MAX_ATTEMPTS },
      },
      data: {
        status: "PROCESSING",
        processingAt: claimTime,
        attemptCount: { increment: 1 },
      },
    });

    if (claim.count !== 1) continue;
    result.claimed += 1;
    const attemptNumber = candidate.attemptCount + 1;

    try {
      await prisma.$transaction(async (tx) => {
        const activeClaim = await tx.auditOutbox.updateMany({
          where: {
            id: candidate.id,
            status: "PROCESSING",
            processingAt: claimTime,
          },
          data: { processingAt: claimTime },
        });

        if (activeClaim.count !== 1) {
          throw new Error("Audit outbox claim was lost before delivery.");
        }

        await createAuditLog(
          {
            id: candidate.eventId,
            action: candidate.action,
            entity: candidate.entity,
            ...(candidate.entityId ? { entityId: candidate.entityId } : {}),
            ...(candidate.description
              ? { description: candidate.description }
              : {}),
            metadata: {
              ...(candidate.metadata as Prisma.InputJsonObject),
              actorType: candidate.actorType,
              ...(candidate.systemActor
                ? { systemActor: candidate.systemActor }
                : {}),
              ...(candidate.branchId
                ? { branchId: candidate.branchId }
                : {}),
            },
            ...(candidate.actorId
              ? { performedById: candidate.actorId }
              : {}),
            corporationId: candidate.corporationId,
            ...(candidate.ipAddress ? { ipAddress: candidate.ipAddress } : {}),
            ...(candidate.userAgent ? { userAgent: candidate.userAgent } : {}),
          },
          tx,
        );

        const markedDelivered = await tx.auditOutbox.updateMany({
          where: {
            id: candidate.id,
            status: "PROCESSING",
            processingAt: claimTime,
          },
          data: {
            status: "DELIVERED",
            processingAt: null,
            processedAt: new Date(),
            failedAt: null,
            lastError: null,
          },
        });

        if (markedDelivered.count !== 1) {
          throw new Error("Audit outbox claim was lost before delivery.");
        }
      });
      result.delivered += 1;
    } catch (error) {
      const failed = attemptNumber >= MAX_ATTEMPTS;
      const retryUpdate = await prisma.auditOutbox.updateMany({
        where: {
          id: candidate.id,
          status: "PROCESSING",
          processingAt: claimTime,
        },
        data: {
          status: failed ? "FAILED" : "RETRY",
          processingAt: null,
          ...(failed
            ? { failedAt: new Date() }
            : {
                failedAt: null,
                nextAttemptAt: new Date(
                  Date.now() + retryDelay(attemptNumber),
                ),
              }),
          lastError: safeAuditErrorCode(error),
        },
      });

      if (retryUpdate.count === 1) {
        if (failed) {
          result.failed += 1;
        } else {
          result.retried += 1;
        }
      }
    }
  }

  return result;
};

export const replayFailedAuditOutbox = async (
  eventId: string,
): Promise<void> => {
  const replay = await prisma.auditOutbox.updateMany({
    where: {
      eventId,
      status: "FAILED",
    },
    data: {
      status: "RETRY",
      attemptCount: 0,
      manualReplayCount: { increment: 1 },
      processingAt: null,
      processedAt: null,
      failedAt: null,
      nextAttemptAt: new Date(),
    },
  });

  if (replay.count !== 1) {
    throw new Error("Failed audit outbox event not found or not replayable.");
  }
};
