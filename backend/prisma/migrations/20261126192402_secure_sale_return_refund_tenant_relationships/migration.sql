
-- ============================================================
-- Secure SaleReturn, SaleReturnItem and Refund tenant relations
-- Safe backfill before enforcing NOT NULL and composite FKs.
-- ============================================================

-- 1. Drop existing single-column foreign keys.
ALTER TABLE "Refund"
DROP CONSTRAINT "Refund_returnId_fkey";

ALTER TABLE "SaleReturn"
DROP CONSTRAINT "SaleReturn_saleId_fkey";

ALTER TABLE "SaleReturnItem"
DROP CONSTRAINT "SaleReturnItem_batchId_fkey";

ALTER TABLE "SaleReturnItem"
DROP CONSTRAINT "SaleReturnItem_returnId_fkey";

ALTER TABLE "SaleReturnItem"
DROP CONSTRAINT "SaleReturnItem_saleItemId_fkey";


-- 2. Add new columns as nullable initially.
ALTER TABLE "Refund"
ADD COLUMN "branchId" TEXT,
ADD COLUMN "corporationId" TEXT;

ALTER TABLE "SaleReturn"
ADD COLUMN "branchId" TEXT,
ADD COLUMN "corporationId" TEXT;

ALTER TABLE "SaleReturnItem"
ADD COLUMN "branchId" TEXT,
ADD COLUMN "corporationId" TEXT,
ADD COLUMN "medicineId" TEXT;


-- 3. Backfill SaleReturn from its Sale.
UPDATE "SaleReturn" sr
SET
    "branchId" = s."branchId",
    "corporationId" = s."corporationId"
FROM "Sale" s
WHERE sr."saleId" = s."id";


-- 4. Backfill SaleReturnItem from its SaleItem.
UPDATE "SaleReturnItem" sri
SET
    "branchId" = si."branchId",
    "corporationId" = si."corporationId",
    "medicineId" = si."medicineId"
FROM "SaleItem" si
WHERE sri."saleItemId" = si."id";


-- 5. Backfill Refund from its SaleReturn.
UPDATE "Refund" r
SET
    "branchId" = sr."branchId",
    "corporationId" = sr."corporationId"
FROM "SaleReturn" sr
WHERE r."returnId" = sr."id";


-- 6. Validate all existing relationships before constraints.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "SaleReturn"
        WHERE "branchId" IS NULL
           OR "corporationId" IS NULL
    ) THEN
        RAISE EXCEPTION
            'SaleReturn tenant backfill failed: missing Sale relationship';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM "SaleReturnItem"
        WHERE "branchId" IS NULL
           OR "corporationId" IS NULL
           OR "medicineId" IS NULL
    ) THEN
        RAISE EXCEPTION
            'SaleReturnItem backfill failed: missing SaleItem relationship';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM "Refund"
        WHERE "branchId" IS NULL
           OR "corporationId" IS NULL
    ) THEN
        RAISE EXCEPTION
            'Refund tenant backfill failed: missing SaleReturn relationship';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM "SaleReturn" sr
        JOIN "Sale" s ON s."id" = sr."saleId"
        WHERE sr."branchId" <> s."branchId"
           OR sr."corporationId" <> s."corporationId"
    ) THEN
        RAISE EXCEPTION
            'SaleReturn tenant mismatch with Sale';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM "SaleReturnItem" sri
        JOIN "SaleItem" si ON si."id" = sri."saleItemId"
        JOIN "SaleReturn" sr ON sr."id" = sri."returnId"
        WHERE sri."branchId" <> si."branchId"
           OR sri."corporationId" <> si."corporationId"
           OR sri."medicineId" <> si."medicineId"
           OR sri."branchId" <> sr."branchId"
           OR sri."corporationId" <> sr."corporationId"
           OR si."saleId" <> sr."saleId"
    ) THEN
        RAISE EXCEPTION
            'SaleReturnItem tenant or sale relationship mismatch';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM "SaleReturnItem" sri
        LEFT JOIN "InventoryBatch" b
          ON b."id" = sri."batchId"
         AND b."branchId" = sri."branchId"
         AND b."medicineId" = sri."medicineId"
         AND b."corporationId" = sri."corporationId"
        WHERE b."id" IS NULL
    ) THEN
        RAISE EXCEPTION
            'SaleReturnItem batch does not match its tenant, branch and medicine';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM "Refund" r
        JOIN "SaleReturn" sr ON sr."id" = r."returnId"
        WHERE r."branchId" <> sr."branchId"
           OR r."corporationId" <> sr."corporationId"
    ) THEN
        RAISE EXCEPTION
            'Refund tenant mismatch with SaleReturn';
    END IF;
END $$;


-- 7. Enforce required tenant fields.
ALTER TABLE "SaleReturn"
ALTER COLUMN "branchId" SET NOT NULL,
ALTER COLUMN "corporationId" SET NOT NULL;

ALTER TABLE "SaleReturnItem"
ALTER COLUMN "branchId" SET NOT NULL,
ALTER COLUMN "corporationId" SET NOT NULL,
ALTER COLUMN "medicineId" SET NOT NULL;

ALTER TABLE "Refund"
ALTER COLUMN "branchId" SET NOT NULL,
ALTER COLUMN "corporationId" SET NOT NULL;


-- 8. Create indexes and composite unique constraints.
CREATE INDEX "Refund_corporationId_branchId_idx"
ON "Refund"("corporationId", "branchId");

CREATE UNIQUE INDEX "Refund_returnId_branchId_corporationId_key"
ON "Refund"("returnId", "branchId", "corporationId");

CREATE INDEX "SaleReturn_corporationId_branchId_idx"
ON "SaleReturn"("corporationId", "branchId");

CREATE UNIQUE INDEX "SaleReturn_id_branchId_corporationId_key"
ON "SaleReturn"("id", "branchId", "corporationId");

CREATE INDEX "SaleReturnItem_corporationId_branchId_idx"
ON "SaleReturnItem"("corporationId", "branchId");


-- 9. Create composite tenant foreign keys.
ALTER TABLE "SaleReturn"
ADD CONSTRAINT "SaleReturn_saleId_branchId_corporationId_fkey"
FOREIGN KEY ("saleId", "branchId", "corporationId")
REFERENCES "Sale"("id", "branchId", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SaleReturnItem"
ADD CONSTRAINT "SaleReturnItem_returnId_branchId_corporationId_fkey"
FOREIGN KEY ("returnId", "branchId", "corporationId")
REFERENCES "SaleReturn"("id", "branchId", "corporationId")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SaleReturnItem"
ADD CONSTRAINT "SaleReturnItem_saleItemId_branchId_corporationId_fkey"
FOREIGN KEY ("saleItemId", "branchId", "corporationId")
REFERENCES "SaleItem"("id", "branchId", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SaleReturnItem"
ADD CONSTRAINT "SaleReturnItem_batchId_branchId_medicineId_corporationId_fkey"
FOREIGN KEY ("batchId", "branchId", "medicineId", "corporationId")
REFERENCES "InventoryBatch"("id", "branchId", "medicineId", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Refund"
ADD CONSTRAINT "Refund_returnId_branchId_corporationId_fkey"
FOREIGN KEY ("returnId", "branchId", "corporationId")
REFERENCES "SaleReturn"("id", "branchId", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;
