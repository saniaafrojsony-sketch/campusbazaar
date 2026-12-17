-- Feature 4: Extend PlatformSetting with rental late fee, trust weights, bulk discount tiers and payment reminder days.

ALTER TABLE "PlatformSetting" ADD COLUMN IF NOT EXISTS "lateFeePerDay" DOUBLE PRECISION NOT NULL DEFAULT 25;
ALTER TABLE "PlatformSetting" ADD COLUMN IF NOT EXISTS "lowTrustThreshold" DOUBLE PRECISION NOT NULL DEFAULT 62;
ALTER TABLE "PlatformSetting" ADD COLUMN IF NOT EXISTS "trustWeightRating" DOUBLE PRECISION NOT NULL DEFAULT 75;
ALTER TABLE "PlatformSetting" ADD COLUMN IF NOT EXISTS "trustWeightCompleted" DOUBLE PRECISION NOT NULL DEFAULT 1.5;
ALTER TABLE "PlatformSetting" ADD COLUMN IF NOT EXISTS "trustWeightUpheld" DOUBLE PRECISION NOT NULL DEFAULT 15;
ALTER TABLE "PlatformSetting" ADD COLUMN IF NOT EXISTS "trustWeightMissed" DOUBLE PRECISION NOT NULL DEFAULT 10;
ALTER TABLE "PlatformSetting" ADD COLUMN IF NOT EXISTS "bulkDiscountTiers" JSONB;
ALTER TABLE "PlatformSetting" ADD COLUMN IF NOT EXISTS "paymentUnconfirmedDays" INTEGER NOT NULL DEFAULT 3;
