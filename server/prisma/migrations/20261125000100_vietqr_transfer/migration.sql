BEGIN;
ALTER TYPE "PaymentMethod" ADD VALUE 'VIETQR';
ALTER TABLE "Order" ADD COLUMN "transferQrUrl" TEXT, ADD COLUMN "transferReference" TEXT,
  ADD COLUMN "transferConfirmedAt" TIMESTAMP(3), ADD COLUMN "transferConfirmedBy" TEXT;
CREATE UNIQUE INDEX "Order_transferReference_key" ON "Order"("transferReference");
COMMIT;
