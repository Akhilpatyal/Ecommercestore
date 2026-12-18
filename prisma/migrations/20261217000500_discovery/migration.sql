-- AlterTable
ALTER TABLE "User" ADD COLUMN     "syncHistory" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Interest" (
    "userId" TEXT NOT NULL,
    "productId" INTEGER NOT NULL,
    "viewedAt" TIMESTAMP(3),
    "watchPrice" INTEGER,
    "watchStock" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Interest_pkey" PRIMARY KEY ("userId","productId")
);

-- CreateIndex
CREATE INDEX "Interest_userId_viewedAt_idx" ON "Interest"("userId", "viewedAt");

-- AddForeignKey
ALTER TABLE "Interest" ADD CONSTRAINT "Interest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Interest" ADD CONSTRAINT "Interest_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "Product_search_trgm" ON "Product" USING gin (lower(name || ' ' || category || ' ' || sku || ' ' || coalesce(brand,'')) gin_trgm_ops) WHERE published;
