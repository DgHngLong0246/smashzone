BEGIN;

ALTER TABLE "Order" ADD COLUMN "discount" DECIMAL(14,2) NOT NULL DEFAULT 0, ADD COLUMN "couponCode" TEXT;
ALTER TABLE "Order" DROP CONSTRAINT "Order_amounts_valid",
  ADD CONSTRAINT "Order_amounts_valid" CHECK ("subtotal" > 0 AND "shippingFee" >= 0
    AND discount >= 0 AND discount <= "subtotal" AND "totalAmount" = "subtotal" + "shippingFee" - discount);

CREATE TABLE "WishlistItem" (
  "userId" TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY ("userId", "productId")
);
CREATE TABLE "Address" (
  id TEXT PRIMARY KEY, "userId" TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "recipientName" TEXT NOT NULL, phone TEXT NOT NULL, "shippingAddress" TEXT NOT NULL, province TEXT NOT NULL,
  "isDefault" BOOLEAN NOT NULL DEFAULT false, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Address_userId_createdAt_idx" ON "Address"("userId", "createdAt");
CREATE UNIQUE INDEX "Address_default_once" ON "Address"("userId") WHERE "isDefault";

CREATE TABLE "Review" (
  id TEXT PRIMARY KEY, "userId" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), comment TEXT NOT NULL,
  approved BOOLEAN NOT NULL DEFAULT false, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "Review_userId_productId_key" ON "Review"("userId", "productId");
CREATE INDEX "Review_productId_approved_createdAt_idx" ON "Review"("productId", approved, "createdAt");

CREATE TABLE "Coupon" (
  code TEXT PRIMARY KEY, percent INTEGER, amount DECIMAL(14,2), "minOrder" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "maxUses" INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, "expiresAt" TIMESTAMP(3) NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  CHECK ((percent IS NOT NULL AND percent BETWEEN 1 AND 100 AND amount IS NULL)
    OR (amount IS NOT NULL AND amount > 0 AND percent IS NULL)),
  CHECK ("minOrder" >= 0 AND used >= 0 AND used <= "maxUses" AND "maxUses" > 0)
);

COMMIT;
