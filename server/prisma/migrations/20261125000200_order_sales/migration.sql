ALTER TABLE "Order"
  ADD COLUMN "confirmedAt" TIMESTAMP(3),
  ADD COLUMN "confirmedBy" TEXT,
  ADD COLUMN "salesRecognizedAt" TIMESTAMP(3);

-- Existing online orders were paid before shipment and COD was paid at delivery.
UPDATE "Order" SET "salesRecognizedAt" = "deliveredAt"
WHERE status = 'DELIVERED' AND "paymentStatus" IN ('PAID', 'REFUNDED');

CREATE INDEX "Order_salesRecognizedAt_idx" ON "Order"("salesRecognizedAt");

CREATE FUNCTION recognize_order_sale() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."salesRecognizedAt" IS NULL AND NEW.status = 'DELIVERED' AND NEW."paymentStatus" = 'PAID' THEN
    NEW."salesRecognizedAt" := CURRENT_TIMESTAMP AT TIME ZONE 'UTC';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER recognize_order_sale
BEFORE INSERT OR UPDATE OF status, "paymentStatus" ON "Order"
FOR EACH ROW EXECUTE FUNCTION recognize_order_sale();

CREATE TABLE "ProductRefund" (
  "orderId" TEXT NOT NULL REFERENCES "Order"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  reference TEXT NOT NULL,
  amount DECIMAL(14,2) NOT NULL CHECK (amount > 0),
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "recordedBy" TEXT NOT NULL,
  CONSTRAINT "ProductRefund_pkey" PRIMARY KEY ("orderId", reference)
);
