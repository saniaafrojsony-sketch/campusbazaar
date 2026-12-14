-- Food search and pre-order fields, plus the student allergen profile.

-- Student allergen list (fixed allergen names, e.g. nuts, dairy).
ALTER TABLE "User" ADD COLUMN "allergens" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Default per-order limit the seller form starts with.
ALTER TABLE "PlatformSetting" ADD COLUMN "defaultMaxPerOrder" INTEGER NOT NULL DEFAULT 5;

-- Existing free-text allergens ("peanuts, dairy") become a lower-case array.
ALTER TABLE "FoodListing"
  ALTER COLUMN "allergens" TYPE TEXT[]
  USING (
    CASE
      WHEN "allergens" IS NULL OR btrim("allergens") = '' THEN ARRAY[]::TEXT[]
      ELSE regexp_split_to_array(lower(btrim("allergens")), '\s*,\s*')
    END
  );
ALTER TABLE "FoodListing" ALTER COLUMN "allergens" SET DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "FoodListing" ALTER COLUMN "allergens" SET NOT NULL;

ALTER TABLE "FoodListing"
  ADD COLUMN "category" TEXT NOT NULL DEFAULT 'OTHER',
  ADD COLUMN "pickupPoint" TEXT NOT NULL DEFAULT 'Campus',
  ADD COLUMN "maxPerOrder" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN "consumeWithinHours" INTEGER;

CREATE INDEX "FoodListing_category_idx" ON "FoodListing"("category");
CREATE INDEX "FoodListing_pickupPoint_idx" ON "FoodListing"("pickupPoint");
