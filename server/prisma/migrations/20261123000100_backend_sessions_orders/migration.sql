BEGIN;

ALTER TABLE "Product" ADD COLUMN "soldCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Product" ADD CONSTRAINT "Product_soldCount_nonnegative" CHECK ("soldCount" >= 0);
ALTER TABLE "Order" ADD COLUMN "deliveredAt" TIMESTAMP(3);

UPDATE "Order" SET "deliveredAt" = "updatedAt" WHERE "status" = 'DELIVERED';
UPDATE "Product" AS product SET "soldCount" = sales.quantity
FROM (
  SELECT item."productId", SUM(item.quantity)::int AS quantity
  FROM "OrderItem" AS item JOIN "Order" AS purchase ON purchase.id = item."orderId"
  WHERE purchase.status = 'DELIVERED'
  GROUP BY item."productId"
) AS sales WHERE product.id = sales."productId";

CREATE TABLE "Session" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "Session_userId_expiresAt_idx" ON "Session"("userId", "expiresAt");
CREATE INDEX "Product_isActive_soldCount_idx" ON "Product"("isActive", "soldCount");
CREATE INDEX "Order_status_deliveredAt_idx" ON "Order"("status", "deliveredAt");

COMMIT;
