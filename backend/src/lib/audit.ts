import type { Request } from "express";
import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import {
  enqueueAuditOutbox,
  type AuditOutboxClient,
  type AuditOutboxEvent,
} from "../services/audit-outbox.service";

export type AuditInput = {
  action: string;
  entity: string;
  entityId?: string;
  description?: string;
  branchId?: string;
  metadata?: Prisma.InputJsonObject;
};

export type SystemAuditContext = {
  corporationId: string;
  actor: string;
  branchId?: string;
};

const sensitiveMetadataKey =
  /password|passphrase|token|secret|authorization|cookie|email|phone|address|dateofbirth|dob|amount|total|price|cost|discount|card|bankaccount|prescription|diagnosis|medical/i;

const sanitizeMetadataValue = (
  value: Prisma.InputJsonValue | null,
  key?: string,
): Prisma.InputJsonValue | null | undefined => {
  if (key && sensitiveMetadataKey.test(key.replace(/[_-]/g, ""))) {
    return undefined;
  }

  if (Array.isArray(value)) {
    const result: (Prisma.InputJsonValue | null)[] = [];
    for (const item of value) {
      const sanitized = sanitizeMetadataValue(item);
      if (sanitized === undefined) continue;
      result.push(sanitized);
    }
    return result;
  }

  if (value !== null && typeof value === "object") {
    const result: Record<string, Prisma.InputJsonValue | null> = {};
    for (const [childKey, childValue] of Object.entries(value)) {
      const sanitized = sanitizeMetadataValue(childValue, childKey);
      if (sanitized !== undefined) result[childKey] = sanitized;
    }
    return result;
  }

  if (typeof value === "number" && !Number.isFinite(value)) {
    return undefined;
  }
  return value;
};

export const sanitizeAuditMetadata = (
  metadata: Prisma.InputJsonObject | undefined,
): Prisma.InputJsonObject => {
  if (!metadata) return {};
  return sanitizeMetadataValue(metadata) as Prisma.InputJsonObject;
};

const validateEvent = (event: AuditOutboxEvent): AuditOutboxEvent => {
  if (!event.corporationId) {
    throw new Error("Cannot record an audit event without an organization.");
  }
  if (event.actorType === "HUMAN" && !event.actorId) {
    throw new Error("Cannot record a human audit event without an actor.");
  }
  if (event.actorType === "SYSTEM" && !event.systemActor) {
    throw new Error("Cannot record a system audit event without a system actor.");
  }
  return event;
};

export const createAuditEvent = (
  req: Request,
  input: AuditInput,
): AuditOutboxEvent => {
  const actorId = req.authSession?.user.id;
  const corporationId = req.organizationId;
  if (!actorId || !corporationId) {
    throw new Error(
      "Cannot record an audit event without an authenticated organization member.",
    );
  }

  return validateEvent({
    eventId: randomUUID(),
    corporationId,
    actorId,
    actorType: "HUMAN",
    action: input.action,
    entity: input.entity,
    ...(input.entityId !== undefined && { entityId: input.entityId }),
    ...(input.description !== undefined && { description: input.description }),
    metadata: sanitizeAuditMetadata(input.metadata),
    ...((input.branchId ?? req.memberBranchId)
      ? { branchId: input.branchId ?? req.memberBranchId! }
      : {}),
    ...(req.ip ? { ipAddress: req.ip } : {}),
    ...(req.get("user-agent")
      ? { userAgent: req.get("user-agent")! }
      : {}),
  });
};

export const createCorporationCreationAuditEvent = (
  req: Request,
  corporationId: string,
  input: AuditInput,
): AuditOutboxEvent => {
  const actorId = req.authSession?.user.id;
  if (!actorId) {
    throw new Error(
      "Cannot record a corporation audit event without an authenticated actor.",
    );
  }

  return validateEvent({
    eventId: randomUUID(),
    corporationId,
    actorId,
    actorType: "HUMAN",
    action: input.action,
    entity: input.entity,
    ...(input.entityId !== undefined && { entityId: input.entityId }),
    ...(input.description !== undefined && { description: input.description }),
    metadata: sanitizeAuditMetadata(input.metadata),
    ...(input.branchId !== undefined ? { branchId: input.branchId } : {}),
    ...(req.ip ? { ipAddress: req.ip } : {}),
    ...(req.get("user-agent")
      ? { userAgent: req.get("user-agent")! }
      : {}),
  });
};

export const createSystemAuditEvent = (
  context: SystemAuditContext,
  input: AuditInput,
): AuditOutboxEvent =>
  validateEvent({
    eventId: randomUUID(),
    corporationId: context.corporationId,
    actorType: "SYSTEM",
    systemActor: context.actor,
    action: input.action,
    entity: input.entity,
    ...(input.entityId !== undefined && { entityId: input.entityId }),
    ...(input.description !== undefined && { description: input.description }),
    metadata: sanitizeAuditMetadata(input.metadata),
    ...(context.branchId ? { branchId: context.branchId } : {}),
  });

export const recordAudit = async (
  req: Request,
  input: AuditInput,
  client?: AuditOutboxClient,
): Promise<void> => {
  await enqueueAuditOutbox(createAuditEvent(req, input), client);
};

export const recordSystemAudit = async (
  context: SystemAuditContext,
  input: AuditInput,
  client?: AuditOutboxClient,
): Promise<void> => {
  await enqueueAuditOutbox(createSystemAuditEvent(context, input), client);
};
