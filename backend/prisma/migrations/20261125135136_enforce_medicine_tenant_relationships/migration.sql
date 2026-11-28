/*
  Warnings:

  - A unique constraint covering the columns `[id,corporationId]` on the table `MedicineCategory` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[id,corporationId]` on the table `TaxRate` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "Medicine" DROP CONSTRAINT "Medicine_categoryId_fkey";

-- DropForeignKey
ALTER TABLE "Medicine" DROP CONSTRAINT "Medicine_taxRateId_fkey";

-- CreateIndex
CREATE UNIQUE INDEX "MedicineCategory_id_corporationId_key" ON "MedicineCategory"("id", "corporationId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxRate_id_corporationId_key" ON "TaxRate"("id", "corporationId");

-- AddForeignKey
ALTER TABLE "Medicine" ADD CONSTRAINT "Medicine_categoryId_corporationId_fkey" FOREIGN KEY ("categoryId", "corporationId") REFERENCES "MedicineCategory"("id", "corporationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Medicine" ADD CONSTRAINT "Medicine_taxRateId_corporationId_fkey" FOREIGN KEY ("taxRateId", "corporationId") REFERENCES "TaxRate"("id", "corporationId") ON DELETE RESTRICT ON UPDATE CASCADE;
