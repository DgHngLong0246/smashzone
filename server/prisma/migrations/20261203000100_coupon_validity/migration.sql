ALTER TABLE "Coupon"
    ADD COLUMN "startsAt" TIMESTAMP(3),
    ADD COLUMN "maxDiscount" DECIMAL(14,2),
    ADD CONSTRAINT "Coupon_valid_dates" CHECK ("startsAt" < "expiresAt"),
    ADD CONSTRAINT "Coupon_valid_max_discount" CHECK (
        "maxDiscount" IS NULL OR ("percent" IS NOT NULL AND "maxDiscount" > 0)
    );
