-- CreateEnum
CREATE TYPE "MarketplaceType" AS ENUM ('B2C', 'B2B');

-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'OUT_OF_STOCK');

-- CreateTable
CREATE TABLE "ProductListing" (
    "id" TEXT NOT NULL,
    "listingType" "MarketplaceType" NOT NULL,
    "status" "ListingStatus" NOT NULL DEFAULT 'ACTIVE',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "price" DECIMAL(10,2) NOT NULL,
    "imageUrl" TEXT,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "corporationId" TEXT NOT NULL,
    "medicineId" TEXT NOT NULL,

    CONSTRAINT "ProductListing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductListing_corporationId_idx" ON "ProductListing"("corporationId");

-- CreateIndex
CREATE INDEX "ProductListing_medicineId_idx" ON "ProductListing"("medicineId");

-- CreateIndex
CREATE INDEX "ProductListing_listingType_status_idx" ON "ProductListing"("listingType", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ProductListing_corporationId_medicineId_listingType_key" ON "ProductListing"("corporationId", "medicineId", "listingType");

-- AddForeignKey
ALTER TABLE "ProductListing" ADD CONSTRAINT "ProductListing_corporationId_fkey" FOREIGN KEY ("corporationId") REFERENCES "Corporation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductListing" ADD CONSTRAINT "ProductListing_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "Medicine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
