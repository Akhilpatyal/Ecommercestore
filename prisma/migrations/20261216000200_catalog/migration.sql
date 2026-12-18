BEGIN;
ALTER TABLE "Product" ADD COLUMN "brand" TEXT, ADD COLUMN "published" BOOLEAN NOT NULL DEFAULT true;
CREATE INDEX "Product_published_category_id_idx" ON "Product"("published","category","id");
COMMIT;
