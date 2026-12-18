-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "description" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "images" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "lowStockAt" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "variantGroup" TEXT,
ADD COLUMN     "variantName" TEXT;

-- CreateTable
CREATE TABLE "ProductChange" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "actorId" TEXT,
    "orderId" TEXT,
    "reason" TEXT NOT NULL,
    "stockDelta" INTEGER NOT NULL,
    "balance" INTEGER NOT NULL,
    "pricePaise" INTEGER NOT NULL,
    "previousPrice" INTEGER,
    "changes" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductChange_productId_id_idx" ON "ProductChange"("productId", "id");

-- CreateIndex
CREATE INDEX "Product_variantGroup_idx" ON "Product"("variantGroup");
