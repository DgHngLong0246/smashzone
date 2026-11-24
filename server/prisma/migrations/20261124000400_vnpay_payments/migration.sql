BEGIN;

CREATE TABLE "Payment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "orderId" TEXT NOT NULL REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "provider" "PaymentMethod" NOT NULL DEFAULT 'VNPAY',
  "transactionRef" TEXT NOT NULL,
  "providerTransactionNo" TEXT,
  "amount" DECIMAL(14,2) NOT NULL CHECK ("amount" > 0),
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "responseCode" TEXT,
  "providerStatus" TEXT,
  "requestIp" TEXT NOT NULL,
  "reviewReason" TEXT,
  "applied" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "paidAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "Payment_transactionRef_key" ON "Payment"("transactionRef");
CREATE UNIQUE INDEX "Payment_providerTransactionNo_key" ON "Payment"("providerTransactionNo");
CREATE INDEX "Payment_orderId_createdAt_idx" ON "Payment"("orderId", "createdAt");
CREATE UNIQUE INDEX "Payment_single_pending" ON "Payment"("orderId") WHERE "status" = 'PENDING';
CREATE UNIQUE INDEX "Payment_single_applied" ON "Payment"("orderId") WHERE "applied";

COMMIT;
