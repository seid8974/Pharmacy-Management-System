
-- Drop the old independent foreign keys.
ALTER TABLE "Inventory"
  DROP CONSTRAINT "Inventory_branchId_fkey";

ALTER TABLE "Inventory"
  DROP CONSTRAINT "Inventory_medicineId_fkey";

ALTER TABLE "InventoryBatch"
  DROP CONSTRAINT "InventoryBatch_branchId_fkey";

ALTER TABLE "InventoryBatch"
  DROP CONSTRAINT "InventoryBatch_medicineId_fkey";

-- Add nullable corporation IDs first.
ALTER TABLE "Inventory"
  ADD COLUMN "corporationId" TEXT;

ALTER TABLE "InventoryBatch"
  ADD COLUMN "corporationId" TEXT;

-- Backfill corporation IDs from the owning branch.
UPDATE "Inventory" AS i
SET "corporationId" = b."corporationId"
FROM "Branch" AS b
WHERE i."branchId" = b."id";

UPDATE "InventoryBatch" AS ib
SET "corporationId" = b."corporationId"
FROM "Branch" AS b
WHERE ib."branchId" = b."id";

-- Add composite unique indexes.
CREATE UNIQUE INDEX "Inventory_id_corporationId_key"
ON "Inventory"("id", "corporationId");

CREATE UNIQUE INDEX "InventoryBatch_id_corporationId_key"
ON "InventoryBatch"("id", "corporationId");

CREATE UNIQUE INDEX "Medicine_id_corporationId_key"
ON "Medicine"("id", "corporationId");

-- Add corporation indexes.
CREATE INDEX "Inventory_corporationId_idx"
ON "Inventory"("corporationId");

CREATE INDEX "InventoryBatch_corporationId_idx"
ON "InventoryBatch"("corporationId");

-- Enforce branch and medicine tenant consistency.
ALTER TABLE "Inventory"
ADD CONSTRAINT "Inventory_branchId_corporationId_fkey"
FOREIGN KEY ("branchId", "corporationId")
REFERENCES "Branch"("id", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Inventory"
ADD CONSTRAINT "Inventory_medicineId_corporationId_fkey"
FOREIGN KEY ("medicineId", "corporationId")
REFERENCES "Medicine"("id", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InventoryBatch"
ADD CONSTRAINT "InventoryBatch_branchId_corporationId_fkey"
FOREIGN KEY ("branchId", "corporationId")
REFERENCES "Branch"("id", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InventoryBatch"
ADD CONSTRAINT "InventoryBatch_medicineId_corporationId_fkey"
FOREIGN KEY ("medicineId", "corporationId")
REFERENCES "Medicine"("id", "corporationId")
ON DELETE RESTRICT ON UPDATE CASCADE;
