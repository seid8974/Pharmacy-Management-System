/*
  Warnings:

  - A unique constraint covering the columns `[id,corporationId,branchId]` on the table `Sale` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[id,branchId,corporationId]` on the table `SaleItem` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "Sale" DROP CONSTRAINT "Sale_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Sale" DROP CONSTRAINT "Sale_customerId_fkey";

-- DropForeignKey
ALTER TABLE "Sale" DROP CONSTRAINT "Sale_userId_fkey";

-- DropForeignKey
ALTER TABLE "SaleItem" DROP CONSTRAINT "SaleItem_batchId_fkey";

-- DropForeignKey
ALTER TABLE "SaleItem" DROP CONSTRAINT "SaleItem_medicineId_fkey";

-- DropForeignKey
ALTER TABLE "SaleItem" DROP CONSTRAINT "SaleItem_saleId_fkey";

-- DropForeignKey
ALTER TABLE "SalePayment" DROP CONSTRAINT "SalePayment_saleId_fkey";

-- AlterTable
ALTER TABLE "SaleItem" ADD COLUMN     "branchId" TEXT,
ADD COLUMN     "corporationId" TEXT;

-- AlterTable
ALTER TABLE "SalePayment" ADD COLUMN     "branchId" TEXT,
ADD COLUMN     "corporationId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Sale_id_branchId_corporationId_key"
ON "Sale"("id", "branchId", "corporationId");

-- CreateIndex
CREATE INDEX "SaleItem_corporationId_idx" ON "SaleItem"("corporationId");

-- CreateIndex
CREATE INDEX "SaleItem_branchId_idx" ON "SaleItem"("branchId");

-- CreateIndex
CREATE UNIQUE INDEX "SaleItem_id_branchId_corporationId_key" ON "SaleItem"("id", "branchId", "corporationId");

-- CreateIndex
CREATE INDEX "SalePayment_corporationId_idx" ON "SalePayment"("corporationId");

-- CreateIndex
CREATE INDEX "SalePayment_branchId_idx" ON "SalePayment"("branchId");

-- Backfill SaleItem tenant and branch IDs
UPDATE "SaleItem" AS si
SET
    "corporationId" = s."corporationId",
    "branchId" = s."branchId"
FROM "Sale" AS s
WHERE si."saleId" = s."id";

-- Backfill SalePayment tenant and branch IDs
UPDATE "SalePayment" AS sp
SET
    "corporationId" = s."corporationId",
    "branchId" = s."branchId"
FROM "Sale" AS s
WHERE sp."saleId" = s."id";

-- Verify backfill
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM "SaleItem"
        WHERE "corporationId" IS NULL OR "branchId" IS NULL
    ) THEN
        RAISE EXCEPTION 'SaleItem tenant backfill failed';
    END IF;

    IF EXISTS (
        SELECT 1 FROM "SalePayment"
        WHERE "corporationId" IS NULL OR "branchId" IS NULL
    ) THEN
        RAISE EXCEPTION 'SalePayment tenant backfill failed';
    END IF;
END $$;

-- Require tenant and branch IDs
ALTER TABLE "SaleItem"
    ALTER COLUMN "corporationId" SET NOT NULL,
    ALTER COLUMN "branchId" SET NOT NULL;

ALTER TABLE "SalePayment"
    ALTER COLUMN "corporationId" SET NOT NULL,
    ALTER COLUMN "branchId" SET NOT NULL;
    
-- AddForeignKey
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_branchId_corporationId_fkey" FOREIGN KEY ("branchId", "corporationId") REFERENCES "Branch"("id", "corporationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_userId_corporationId_fkey" FOREIGN KEY ("userId", "corporationId") REFERENCES "User"("id", "corporationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_customerId_corporationId_fkey" FOREIGN KEY ("customerId", "corporationId") REFERENCES "Customer"("id", "corporationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_saleId_branchId_corporationId_fkey" FOREIGN KEY ("saleId", "branchId", "corporationId") REFERENCES "Sale"("id", "branchId", "corporationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_medicineId_corporationId_fkey" FOREIGN KEY ("medicineId", "corporationId") REFERENCES "Medicine"("id", "corporationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_batchId_branchId_medicineId_corporationId_fkey" FOREIGN KEY ("batchId", "branchId", "medicineId", "corporationId") REFERENCES "InventoryBatch"("id", "branchId", "medicineId", "corporationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalePayment" ADD CONSTRAINT "SalePayment_saleId_branchId_corporationId_fkey" FOREIGN KEY ("saleId", "branchId", "corporationId") REFERENCES "Sale"("id", "branchId", "corporationId") ON DELETE RESTRICT ON UPDATE CASCADE;
