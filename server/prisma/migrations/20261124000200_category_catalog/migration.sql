BEGIN;

ALTER TABLE "Category" ADD COLUMN "imageUrl" TEXT,
  ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 100;

UPDATE "Category" AS c SET "imageUrl" = defaults.image, "sortOrder" = defaults.position
FROM (VALUES
  ('vot-cau-long', '/images/category-0.jpg', 0),
  ('giay-cau-long', '/images/category-1.jpg', 1),
  ('quan-ao-cau-long', '/images/category-2.jpg', 2),
  ('tui-va-balo', '/images/category-3.jpg', 3),
  ('cau-long', '/images/category-4.jpg', 4),
  ('day-cuoc', '/images/category-5.jpg', 5),
  ('phu-kien', '/images/category-8.jpg', 7)
) AS defaults(slug, image, position) WHERE c.slug = defaults.slug;

INSERT INTO "Category" (id, name, slug, "imageUrl", "sortOrder")
VALUES ('sz-category-grip', 'Quấn cán vợt', 'quan-can', '/images/category-6.jpg', 6)
ON CONFLICT (slug) DO NOTHING;

UPDATE "Product" SET "categoryId" = (SELECT id FROM "Category" WHERE slug = 'quan-can')
WHERE slug IN ('yonex-ac102-super-grap', 'kumpoo-grip-gp100')
  AND "categoryId" = (SELECT id FROM "Category" WHERE slug = 'phu-kien');

ALTER TABLE "ProductVariant" ADD COLUMN "price" DECIMAL(14,2),
  ADD CONSTRAINT "ProductVariant_price_positive" CHECK ("price" IS NULL OR "price" > 0);
ALTER TABLE "OrderItem" ADD COLUMN "sku" TEXT;

COMMIT;
