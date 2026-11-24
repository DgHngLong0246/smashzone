BEGIN;

ALTER TABLE "Payment" ADD COLUMN "refundedAt" TIMESTAMP(3), ADD COLUMN "refundReference" TEXT;
CREATE TABLE "UploadedImage" (
  "publicId" TEXT PRIMARY KEY, "imageUrl" TEXT NOT NULL,
  "touchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleting BOOLEAN NOT NULL DEFAULT false, "deletedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "UploadedImage_imageUrl_key" ON "UploadedImage"("imageUrl");
CREATE INDEX "UploadedImage_deletedAt_touchedAt_idx" ON "UploadedImage"("deletedAt", "touchedAt");

COMMIT;
