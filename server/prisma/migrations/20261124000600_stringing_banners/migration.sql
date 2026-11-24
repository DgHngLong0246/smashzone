BEGIN;

ALTER TABLE "Product" ADD COLUMN "stringing" JSONB;
ALTER TABLE "OrderItem" ADD COLUMN "stringing" JSONB;
CREATE TABLE "Banner" (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, "imageUrl" TEXT NOT NULL, link TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 100, "isActive" BOOLEAN NOT NULL DEFAULT true
);
CREATE INDEX "Banner_isActive_sortOrder_idx" ON "Banner"("isActive", "sortOrder");

COMMIT;
