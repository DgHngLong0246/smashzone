ALTER TABLE "Order" ADD COLUMN "reviewStage" TEXT NOT NULL DEFAULT 'NEW',
 ADD COLUMN "nextContactAt" TIMESTAMP(3), ADD COLUMN "holdUntil" TIMESTAMP(3), ADD COLUMN "deliveryEstimate" TIMESTAMP(3);
UPDATE "Order" SET "reviewStage" = status::text WHERE status <> 'PENDING';
CREATE INDEX "Order_reviewStage_nextContactAt_idx" ON "Order"("reviewStage","nextContactAt");
CREATE INDEX "Order_phone_createdAt_idx" ON "Order"(phone,"createdAt");
CREATE TABLE "OrderEvent" (
 id TEXT PRIMARY KEY, "orderId" TEXT NOT NULL REFERENCES "Order"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 actor TEXT, action TEXT NOT NULL, message TEXT NOT NULL, internal JSONB,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "OrderEvent_orderId_createdAt_idx" ON "OrderEvent"("orderId","createdAt");
