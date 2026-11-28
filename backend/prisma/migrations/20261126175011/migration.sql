-- DropForeignKey
ALTER TABLE "StockAdjustment" DROP CONSTRAINT "StockAdjustment_branchId_fkey";

-- DropForeignKey
ALTER TABLE "StockAdjustmentItem" DROP CONSTRAINT "StockAdjustmentItem_adjustmentId_fkey";

-- DropForeignKey
ALTER TABLE "StockAdjustmentItem" DROP CONSTRAINT "StockAdjustmentItem_batchId_fkey";

-- DropForeignKey
ALTER TABLE "StockAdjustmentItem" DROP CONSTRAINT "StockAdjustmentItem_medicineId_fkey";

-- DropForeignKey
ALTER TABLE "StockMovement" DROP CONSTRAINT "StockMovement_batchId_fkey";

-- DropForeignKey
ALTER TABLE "StockMovement" DROP CONSTRAINT "StockMovement_branchId_fkey";

-- DropForeignKey
ALTER TABLE "StockMovement" DROP CONSTRAINT "StockMovement_medicineId_fkey";

-- RenameForeignKey
ALTER TABLE "StockAdjustmentItem" RENAME CONSTRAINT "StockAdjustmentItem_batchId_branchId_medicineId_corporationId_f" TO "StockAdjustmentItem_batchId_branchId_medicineId_corporatio_fkey";
