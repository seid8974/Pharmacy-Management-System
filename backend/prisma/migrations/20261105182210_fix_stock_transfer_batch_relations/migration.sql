-- AlterTable
ALTER TABLE "StockTransferItem" ADD COLUMN     "destinationBatchId" TEXT;

-- CreateIndex
CREATE INDEX "StockTransferItem_destinationBatchId_idx" ON "StockTransferItem"("destinationBatchId");

-- AddForeignKey
ALTER TABLE "StockTransferItem" ADD CONSTRAINT "StockTransferItem_destinationBatchId_fkey" FOREIGN KEY ("destinationBatchId") REFERENCES "InventoryBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
