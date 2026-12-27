ALTER TABLE "Order" ALTER COLUMN "userId" DROP NOT NULL,
  ADD COLUMN "guestHash" TEXT, ADD COLUMN "guestEmail" TEXT, ADD COLUMN "ward" TEXT;
CREATE UNIQUE INDEX "Order_guestHash_idempotencyKey_key" ON "Order"("guestHash","idempotencyKey");
ALTER TABLE "Order" ADD CONSTRAINT "order_single_owner" CHECK (("userId" IS NULL) <> ("guestHash" IS NULL));
