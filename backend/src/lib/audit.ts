
import type { Request } from "express";
import type { Prisma } from "@prisma/client";
import { createAuditLog } from "../services/audit-log.service";

type AuditInput = {
  action: string;
  entity: string;
  entityId?: string;
  description: string;
  metadata?: Prisma.InputJsonObject;
};

export const recordAudit = async (
  req: Request,
  input: AuditInput,
): Promise<void> => {
  try {
    const userId = req.authSession?.user.id;
    const corporationId = req.organizationId;

    if (!userId || !corporationId) return;

    await createAuditLog({
      action: input.action,
      entity: input.entity,
      description: input.description,
      corporationId,
      performedById: userId,
      ...(input.entityId !== undefined && {
        entityId: input.entityId,
      }),
      ...(input.metadata && {
        metadata: {
          ...input.metadata,
          ...(req.memberBranchId
            ? { branchId: req.memberBranchId }
            : {}),
        },
      }),
      ...(req.ip && { ipAddress: req.ip }),
      ...(req.get("user-agent") && {
        userAgent: req.get("user-agent")!,
      }),
    });
  } catch (error) {
    console.error("Audit logging failed:", error);
  }
};
