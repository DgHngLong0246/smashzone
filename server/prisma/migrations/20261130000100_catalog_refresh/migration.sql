ALTER TABLE "Product"
  ALTER COLUMN "price" DROP NOT NULL,
  ADD COLUMN "modelCode" TEXT,
  ADD COLUMN "catalogKey" TEXT,
  ADD COLUMN "archived" BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT "Product_visible_requires_price" CHECK (NOT "isActive" OR "price" IS NOT NULL);

CREATE UNIQUE INDEX "Product_catalogKey_key" ON "Product"("catalogKey");
