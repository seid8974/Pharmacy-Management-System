/*
  Warnings:

  - A unique constraint covering the columns `[id,corporationId]` on the table `Customer` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[id,corporationId]` on the table `Purchase` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[id,corporationId]` on the table `Supplier` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "Purchase" DROP CONSTRAINT "Purchase_branchId_fkey";

-- DropForeignKey
ALTER TABLE "Purchase" DROP CONSTRAINT "Purchase_supplierId_fkey";

-- DropForeignKey
ALTER TABLE "PurchaseItem" DROP CONSTRAINT "PurchaseItem_medicineId_fkey";

-- DropForeignKey
ALTER TABLE "PurchaseItem" DROP CONSTRAINT "PurchaseItem_purchaseId_fkey";

-- DropForeignKey
ALTER TABLE "PurchasePayment" DROP CONSTRAINT "PurchasePayment_purchaseId_fkey";

-- AlterTable
ALTER TABLE "PurchaseItem" ADD COLUMN     "corporationId" TEXT;

-- AlterTable
ALTER TABLE "PurchasePayment" ADD COLUMN     "corporationId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Customer_id_corporationId_key" ON "Customer"("id", "corporationId");

-- CreateIndex
CREATE UNIQUE INDEX "Purchase_id_corporationId_key" ON "Purchase"("id", "corporationId");

-- CreateIndex
CREATE INDEX "PurchaseItem_corporationId_idx" ON "PurchaseItem"("corporationId");

-- CreateIndex
CREATE INDEX "PurchasePayment_corporationId_idx" ON "PurchasePayment"("corporationId");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_id_corporationId_key" ON "Supplier"("id", "corporationId");

-- Backfill PurchaseItem tenant IDs from their parent purchases
UPDATE "PurchaseItem" AS pi
SET "corporationId" = p."corporationId"
FROM "Purchase" AS p
WHERE pi."purchaseId" = p."id";

-- Backfill PurchasePayment tenant IDs from their parent purchases
UPDATE "PurchasePayment" AS pp
SET "corporationId" = p."corporationId"
FROM "Purchase" AS p
WHERE pp."purchaseId" = p."id";

-- Verify all existing rows have a tenant ID
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "PurchaseItem"
        WHERE "corporationId" IS NULL
    ) THEN
        RAISE EXCEPTION 'PurchaseItem tenant backfill failed: NULL corporationId found';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM "PurchasePayment"
        WHERE "corporationId" IS NULL
    ) THEN
        RAISE EXCEPTION 'PurchasePayment tenant backfill failed: NULL corporationId found';
    END IF;
END $$;

-- Enforce required tenant IDs
ALTER TABLE "PurchaseItem"
ALTER COLUMN "corporationId" SET NOT NULL;

ALTER TABLE "PurchasePayment"
ALTER COLUMN "corporationId" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_branchId_corporationId_fkey" FOREIGN KEY ("branchId", "corporationId") REFERENCES "Branch"("id", "corporationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_supplierId_corporationId_fkey" FOREIGN KEY ("supplierId", "corporationId") REFERENCES "Supplier"("id", "corporationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseItem" ADD CONSTRAINT "PurchaseItem_purchaseId_corporationId_fkey" FOREIGN KEY ("purchaseId", "corporationId") REFERENCES "Purchase"("id", "corporationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseItem" ADD CONSTRAINT "PurchaseItem_medicineId_corporationId_fkey" FOREIGN KEY ("medicineId", "corporationId") REFERENCES "Medicine"("id", "corporationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchasePayment" ADD CONSTRAINT "PurchasePayment_purchaseId_corporationId_fkey" FOREIGN KEY ("purchaseId", "corporationId") REFERENCES "Purchase"("id", "corporationId") ON DELETE RESTRICT ON UPDATE CASCADE;
