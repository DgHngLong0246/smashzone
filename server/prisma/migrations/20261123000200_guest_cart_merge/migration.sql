CREATE TABLE "CartMergeReceipt" (
  "cartId" TEXT NOT NULL,
  "mergeId" TEXT NOT NULL,
  "changes" JSONB NOT NULL,
  CONSTRAINT "CartMergeReceipt_pkey" PRIMARY KEY ("cartId", "mergeId"),
  CONSTRAINT "CartMergeReceipt_cartId_fkey" FOREIGN KEY ("cartId") REFERENCES "Cart"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
