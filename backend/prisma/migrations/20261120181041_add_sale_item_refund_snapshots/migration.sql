-- AlterTable
ALTER TABLE "SaleItem" ADD COLUMN     "saleDiscount" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "taxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "organization_role_definition" ALTER COLUMN "updatedAt" DROP DEFAULT;
