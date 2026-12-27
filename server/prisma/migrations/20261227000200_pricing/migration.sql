ALTER TABLE "OrderItem" ADD COLUMN pricing JSONB;
CREATE TABLE "PriceRule" (
  key TEXT PRIMARY KEY, cost DECIMAL(14,2) CHECK(cost > 0),
  extra DECIMAL(14,2) NOT NULL CHECK(extra >= 0),
  minimum DECIMAL(14,2) NOT NULL CHECK(minimum >= 0),
  margin INT NOT NULL CHECK(margin BETWEEN 0 AND 99),
  enabled BOOLEAN NOT NULL, rates INTEGER[] NOT NULL, stack BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
ALTER TABLE "Coupon" ADD COLUMN scope JSONB;
ALTER TABLE "PriceRule" ADD COLUMN policy JSONB;
ALTER TABLE "ProductRefund" ADD COLUMN "recoveredCost" DECIMAL(14,2) NOT NULL DEFAULT 0 CHECK ("recoveredCost" >= 0);
