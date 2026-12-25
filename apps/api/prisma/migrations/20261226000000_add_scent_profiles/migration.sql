-- CreateTable (additive and safe if already present from legacy db push)
CREATE TABLE IF NOT EXISTS "ScentProfile" (
    "id" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "descriptionEn" TEXT,
    "descriptionAr" TEXT,
    "imageUrl" TEXT,
    "icon" TEXT,
    "colorHex" TEXT DEFAULT '#78350f',
    "isFeatured" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScentProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ProductScentProfile" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "scentProfileId" TEXT NOT NULL,

    CONSTRAINT "ProductScentProfile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ScentProfile_slug_key" ON "ScentProfile"("slug");
CREATE INDEX IF NOT EXISTS "ScentProfile_slug_idx" ON "ScentProfile"("slug");
CREATE INDEX IF NOT EXISTS "ScentProfile_isFeatured_idx" ON "ScentProfile"("isFeatured");
CREATE INDEX IF NOT EXISTS "ProductScentProfile_productId_idx" ON "ProductScentProfile"("productId");
CREATE INDEX IF NOT EXISTS "ProductScentProfile_scentProfileId_idx" ON "ProductScentProfile"("scentProfileId");
CREATE UNIQUE INDEX IF NOT EXISTS "ProductScentProfile_productId_scentProfileId_key" ON "ProductScentProfile"("productId", "scentProfileId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ProductScentProfile_productId_fkey'
  ) THEN
    ALTER TABLE "ProductScentProfile" ADD CONSTRAINT "ProductScentProfile_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ProductScentProfile_scentProfileId_fkey'
  ) THEN
    ALTER TABLE "ProductScentProfile" ADD CONSTRAINT "ProductScentProfile_scentProfileId_fkey" FOREIGN KEY ("scentProfileId") REFERENCES "ScentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
