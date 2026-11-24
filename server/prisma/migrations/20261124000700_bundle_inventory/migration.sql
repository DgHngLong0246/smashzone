BEGIN;

ALTER TABLE "Product" ADD COLUMN "isBundle" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "BundlePart" (
  id TEXT PRIMARY KEY, "bundleId" TEXT NOT NULL REFERENCES "Product"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "variantId" TEXT, quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  CHECK ("productId" <> "bundleId"),
  FOREIGN KEY ("productId", "variantId") REFERENCES "ProductVariant"("productId", id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "BundlePart_bundleId_idx" ON "BundlePart"("bundleId");
CREATE INDEX "BundlePart_productId_variantId_idx" ON "BundlePart"("productId", "variantId");
CREATE UNIQUE INDEX "BundlePart_with_sku" ON "BundlePart"("bundleId", "productId", "variantId") WHERE "variantId" IS NOT NULL;
CREATE UNIQUE INDEX "BundlePart_without_sku" ON "BundlePart"("bundleId", "productId") WHERE "variantId" IS NULL;

CREATE TABLE "OrderItemInventory" (
  id TEXT PRIMARY KEY, "orderItemId" TEXT NOT NULL REFERENCES "OrderItem"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "variantId" TEXT, quantity INTEGER NOT NULL CHECK (quantity > 0), label TEXT NOT NULL,
  FOREIGN KEY ("productId", "variantId") REFERENCES "ProductVariant"("productId", id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "OrderItemInventory_orderItemId_idx" ON "OrderItemInventory"("orderItemId");
CREATE INDEX "OrderItemInventory_productId_variantId_idx" ON "OrderItemInventory"("productId", "variantId");

COMMIT;
