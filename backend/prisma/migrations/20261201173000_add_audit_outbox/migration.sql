CREATE TYPE "AuditActorType" AS ENUM ('HUMAN', 'SYSTEM');

CREATE TYPE "AuditOutboxStatus" AS ENUM (
    'PENDING',
    'PROCESSING',
    'RETRY',
    'DELIVERED',
    'FAILED'
);

ALTER TABLE "Corporation"
    ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "AuditOutbox" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "corporationId" TEXT NOT NULL,
    "branchId" TEXT,
    "actorId" TEXT,
    "actorType" "AuditActorType" NOT NULL,
    "systemActor" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "description" TEXT,
    "metadata" JSONB,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "status" "AuditOutboxStatus" NOT NULL DEFAULT 'PENDING',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "manualReplayCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processingAt" TIMESTAMP(3),
    "processedAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastError" VARCHAR(500),

    CONSTRAINT "AuditOutbox_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AuditOutbox_corporationId_fkey"
        FOREIGN KEY ("corporationId")
        REFERENCES "Corporation"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT "AuditOutbox_branchId_corporationId_fkey"
        FOREIGN KEY ("branchId", "corporationId")
        REFERENCES "Branch"("id", "corporationId")
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "AuditOutbox_eventId_key"
    ON "AuditOutbox"("eventId");

CREATE INDEX "AuditOutbox_status_nextAttemptAt_idx"
    ON "AuditOutbox"("status", "nextAttemptAt");

CREATE INDEX "AuditOutbox_status_processingAt_idx"
    ON "AuditOutbox"("status", "processingAt");

CREATE INDEX "AuditOutbox_status_createdAt_idx"
    ON "AuditOutbox"("status", "createdAt");

CREATE INDEX "AuditOutbox_corporationId_createdAt_idx"
    ON "AuditOutbox"("corporationId", "createdAt");

CREATE INDEX "AuditOutbox_branchId_idx"
    ON "AuditOutbox"("branchId");
