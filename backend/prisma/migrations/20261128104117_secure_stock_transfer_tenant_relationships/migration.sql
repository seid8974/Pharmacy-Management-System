
-- Secure StockTransfer tenant relationships.
-- Existing data is preserved through backfilling before NOT NULL constraints.

-- 1. Drop old foreign keys.
ALTER TABLE "StockTransfer"
DROP CONSTRAINT "StockTransfer_fromBranchId_fkey";

ALTER TABLE "StockTransfer"
DROP CONSTRAINT "StockTransfer_toBranchId_fkey";

ALTER TABLE "StockTransferItem"
DROP CONSTRAINT "StockTransferItem_batchId_fkey";

ALTER TABLE "StockTransferItem"
DROP CONSTRAINT "StockTransferItem_destinationBatchId_fkey";

ALTER TABLE "StockTransferItem"
DROP CONSTRAINT "StockTransferItem_medicineId_fkey";

ALTER TABLE "StockTransferItem"
DROP CONSTRAINT "StockTransferItem_transferId_fkey";

-- 2. Drop old indexes.
DROP INDEX "StockTransfer_fromBranchId_idx";
DROP INDEX "StockTransfer_toBranchId_idx";

DROP INDEX "StockTransferItem_batchId_idx";
DROP INDEX "StockTransferItem_destinationBatchId_idx";
DROP INDEX "StockTransferItem_medicineId_idx";
DROP INDEX "StockTransferItem_transferId_idx";

-- 3. Add new columns as nullable first.
ALTER TABLE "StockTransfer"
ADD COLUMN "corporationId" TEXT;

ALTER TABLE "StockTransferItem"
ADD COLUMN "corporationId" TEXT,
ADD COLUMN "fromBranchId" TEXT,
ADD COLUMN "toBranchId" TEXT;

-- 4. Backfill transfer corporation from its source branch.
UPDATE "StockTransfer" st
SET "corporationId" = b."corporationId"
FROM "Branch" b
WHERE b.id = st."fromBranchId";

-- 5. Backfill transfer item tenant and branch fields
-- from the parent transfer.
UPDATE "StockTransferItem" sti
SET
    "corporationId" = st."corporationId",
    "fromBranchId" = st."fromBranchId",
    "toBranchId" = st."toBranchId"
FROM "StockTransfer" st
WHERE st.id = sti."transferId";

-- 6. Ensure no rows were missed during backfilling.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "StockTransfer"
        WHERE "corporationId" IS NULL
    ) THEN
        RAISE EXCEPTION 'StockTransfer corporationId backfill failed';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM "StockTransferItem"
        WHERE "corporationId" IS NULL
           OR "fromBranchId" IS NULL
           OR "toBranchId" IS NULL
    ) THEN
        RAISE EXCEPTION 'StockTransferItem backfill failed';
    END IF;
END $$;

-- 7. Make the new columns required.
ALTER TABLE "StockTransfer"
ALTER COLUMN "corporationId" SET NOT NULL;

ALTER TABLE "StockTransferItem"
ALTER COLUMN "corporationId" SET NOT NULL,
ALTER COLUMN "fromBranchId" SET NOT NULL,
ALTER COLUMN "toBranchId" SET NOT NULL;

-- 8. Create indexes.
CREATE INDEX "StockTransfer_corporationId_idx"
ON "StockTransfer"("corporationId");

CREATE INDEX "StockTransfer_fromBranchId_corporationId_idx"
ON "StockTransfer"("fromBranchId", "corporationId");

CREATE INDEX "StockTransfer_toBranchId_corporationId_idx"
ON "StockTransfer"("toBranchId", "corporationId");

CREATE UNIQUE INDEX "StockTransfer_id_corporationId_fromBranchId_toBranchId_key"
ON "StockTransfer"("id", "corporationId", "fromBranchId", "toBranchId");

CREATE INDEX "StockTransferItem_transferId_corporationId_idx"
ON "StockTransferItem"("transferId", "corporationId");

CREATE INDEX "StockTransferItem_medicineId_corporationId_idx"
ON "StockTransferItem"("medicineId", "corporationId");

CREATE INDEX "StockTransferItem_batchId_fromBranchId_medicine_corporati_idx"
ON "StockTransferItem"("batchId", "fromBranchId", "medicineId", "corporationId");

CREATE INDEX "StockTransferItem_destinationBatchId_toBranchId_medicine_corporati_idx"
ON "StockTransferItem"("destinationBatchId", "toBranchId", "medicineId", "corporationId");

-- 9. Add tenant-safe foreign keys.
ALTER TABLE "StockTransfer"
ADD CONSTRAINT "StockTransfer_corporationId_fkey"
FOREIGN KEY ("corporationId")
REFERENCES "Corporation"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockTransfer"
ADD CONSTRAINT "StockTransfer_fromBranchId_corporationId_fkey"
FOREIGN KEY ("fromBranchId", "corporationId")
REFERENCES "Branch"("id", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockTransfer"
ADD CONSTRAINT "StockTransfer_toBranchId_corporationId_fkey"
FOREIGN KEY ("toBranchId", "corporationId")
REFERENCES "Branch"("id", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockTransferItem"
ADD CONSTRAINT "StockTransferItem_corporationId_fkey"
FOREIGN KEY ("corporationId")
REFERENCES "Corporation"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockTransferItem"
ADD CONSTRAINT "StockTransferItem_transferId_corporationId_fromBranchId_to_fkey"
FOREIGN KEY ("transferId", "corporationId", "fromBranchId", "toBranchId")
REFERENCES "StockTransfer"("id", "corporationId", "fromBranchId", "toBranchId")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StockTransferItem"
ADD CONSTRAINT "StockTransferItem_medicineId_corporationId_fkey"
FOREIGN KEY ("medicineId", "corporationId")
REFERENCES "Medicine"("id", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockTransferItem"
ADD CONSTRAINT "StockTransferItem_batchId_fromBranchId_medicine_corporat_fkey"
FOREIGN KEY ("batchId", "fromBranchId", "medicineId", "corporationId")
REFERENCES "InventoryBatch"("id", "branchId", "medicineId", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockTransferItem"
ADD CONSTRAINT "StockTransferItem_destinationBatchId_toBranchId_medicine_fkey"
FOREIGN KEY ("destinationBatchId", "toBranchId", "medicineId", "corporationId")
REFERENCES "InventoryBatch"("id", "branchId", "medicineId", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;
