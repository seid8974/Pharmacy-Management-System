/*
  Warnings:

  - Made the column `corporationId` on table `Inventory` required. This step will fail if there are existing NULL values in that column.
  - Made the column `corporationId` on table `InventoryBatch` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "Inventory" ALTER COLUMN "corporationId" SET NOT NULL;

-- AlterTable
ALTER TABLE "InventoryBatch" ALTER COLUMN "corporationId" SET NOT NULL;
