-- 1. Add new columns as nullable first.
ALTER TABLE "StockMovement"
ADD COLUMN "corporationId" TEXT;

ALTER TABLE "StockAdjustment"
ADD COLUMN "corporationId" TEXT;

ALTER TABLE "StockAdjustmentItem"
ADD COLUMN "branchId" TEXT,
ADD COLUMN "corporationId" TEXT;

-- 2. Backfill tenant information from existing relationships.
UPDATE "StockMovement" sm
SET "corporationId" = b."corporationId"
FROM "Branch" b
WHERE sm."branchId" = b.id;

UPDATE "StockAdjustment" sa
SET "corporationId" = b."corporationId"
FROM "Branch" b
WHERE sa."branchId" = b.id;

UPDATE "StockAdjustmentItem" sai
SET
    "branchId" = sa."branchId",
    "corporationId" = sa."corporationId"
FROM "StockAdjustment" sa
WHERE sai."adjustmentId" = sa.id;

-- 3. Enforce required tenant fields.
ALTER TABLE "StockMovement"
ALTER COLUMN "corporationId" SET NOT NULL;

ALTER TABLE "StockAdjustment"
ALTER COLUMN "corporationId" SET NOT NULL;

ALTER TABLE "StockAdjustmentItem"
ALTER COLUMN "branchId" SET NOT NULL,
ALTER COLUMN "corporationId" SET NOT NULL;

-- 4. Add composite unique constraints.
ALTER TABLE "InventoryBatch"
ADD CONSTRAINT "InventoryBatch_id_branchId_medicineId_corporationId_key"
UNIQUE ("id", "branchId", "medicineId", "corporationId");

ALTER TABLE "StockAdjustment"
ADD CONSTRAINT "StockAdjustment_id_branchId_corporationId_key"
UNIQUE ("id", "branchId", "corporationId");

ALTER TABLE "StockMovement"
ADD CONSTRAINT "StockMovement_id_corporationId_key"
UNIQUE ("id", "corporationId");

-- 5. Add indexes.
CREATE INDEX "StockMovement_corporationId_idx"
ON "StockMovement"("corporationId");

CREATE INDEX "StockAdjustment_corporationId_idx"
ON "StockAdjustment"("corporationId");

CREATE INDEX "StockAdjustmentItem_corporationId_idx"
ON "StockAdjustmentItem"("corporationId");

CREATE INDEX "StockAdjustmentItem_branchId_idx"
ON "StockAdjustmentItem"("branchId");

-- 6. Enforce StockMovement tenant relationships.
ALTER TABLE "StockMovement"
ADD CONSTRAINT "StockMovement_branchId_corporationId_fkey"
FOREIGN KEY ("branchId", "corporationId")
REFERENCES "Branch"("id", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockMovement"
ADD CONSTRAINT "StockMovement_medicineId_corporationId_fkey"
FOREIGN KEY ("medicineId", "corporationId")
REFERENCES "Medicine"("id", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockMovement"
ADD CONSTRAINT "StockMovement_batchId_branchId_medicineId_corporationId_fkey"
FOREIGN KEY ("batchId", "branchId", "medicineId", "corporationId")
REFERENCES "InventoryBatch"("id", "branchId", "medicineId", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- 7. Enforce StockAdjustment tenant relationships.
ALTER TABLE "StockAdjustment"
ADD CONSTRAINT "StockAdjustment_branchId_corporationId_fkey"
FOREIGN KEY ("branchId", "corporationId")
REFERENCES "Branch"("id", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- 8. Enforce StockAdjustmentItem tenant relationships.
ALTER TABLE "StockAdjustmentItem"
ADD CONSTRAINT "StockAdjustmentItem_adjustmentId_branchId_corporationId_fkey"
FOREIGN KEY ("adjustmentId", "branchId", "corporationId")
REFERENCES "StockAdjustment"("id", "branchId", "corporationId")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StockAdjustmentItem"
ADD CONSTRAINT "StockAdjustmentItem_medicineId_corporationId_fkey"
FOREIGN KEY ("medicineId", "corporationId")
REFERENCES "Medicine"("id", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockAdjustmentItem"
ADD CONSTRAINT "StockAdjustmentItem_batchId_branchId_medicineId_corporationId_fkey"
FOREIGN KEY ("batchId", "branchId", "medicineId", "corporationId")
REFERENCES "InventoryBatch"("id", "branchId", "medicineId", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;