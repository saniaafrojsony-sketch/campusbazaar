-- Feature 4: Extend PlatformSetting with rental late fee, trust weights, bulk discount tiers and payment reminder days.

ALTER TABLE "PlatformSetting" ADD COLUMN "lateFeePerDay" DOUBLE PRECISION NOT NULL DEFAULT 25;
ALTER TABLE "PlatformSetting" ADD COLUMN "lowTrustThreshold" DOUBLE PRECISION NOT NULL DEFAULT 62;
ALTER TABLE "PlatformSetting" ADD COLUMN "trustWeightRating" DOUBLE PRECISION NOT NULL DEFAULT 75;
ALTER TABLE "PlatformSetting" ADD COLUMN "trustWeightCompleted" DOUBLE PRECISION NOT NULL DEFAULT 1.5;
ALTER TABLE "PlatformSetting" ADD COLUMN "trustWeightUpheld" DOUBLE PRECISION NOT NULL DEFAULT 15;
ALTER TABLE "PlatformSetting" ADD COLUMN "trustWeightMissed" DOUBLE PRECISION NOT NULL DEFAULT 10;
ALTER TABLE "PlatformSetting" ADD COLUMN "bulkDiscountTiers" JSONB;
ALTER TABLE "PlatformSetting" ADD COLUMN "paymentUnconfirmedDays" INTEGER NOT NULL DEFAULT 3;
