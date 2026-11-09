/*
  Warnings:

  - You are about to drop the column `medicineId` on the `StockAdjustment` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "StockAdjustment" DROP CONSTRAINT "StockAdjustment_medicineId_fkey";

-- AlterTable
ALTER TABLE "StockAdjustment" DROP COLUMN "medicineId";
