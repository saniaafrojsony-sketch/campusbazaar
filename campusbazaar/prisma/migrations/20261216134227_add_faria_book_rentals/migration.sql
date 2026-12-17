-- AlterTable
ALTER TABLE "PlatformSetting" ADD COLUMN IF NOT EXISTS "lateFeePerDay" DOUBLE PRECISION NOT NULL DEFAULT 15;

-- CreateTable
CREATE TABLE IF NOT EXISTS "BookRental" (
    "id" SERIAL NOT NULL,
    "bookTitle" TEXT NOT NULL,
    "courseCode" TEXT,
    "ownerId" INTEGER NOT NULL,
    "renterId" INTEGER,
    "rentalDays" INTEGER NOT NULL,
    "rentalFee" DOUBLE PRECISION NOT NULL,
    "depositAmount" DOUBLE PRECISION NOT NULL,
    "lateFeePerDay" DOUBLE PRECISION NOT NULL DEFAULT 15,
    "rentedAt" TIMESTAMP(3),
    "dueDate" TIMESTAMP(3),
    "returnedAt" TIMESTAMP(3),
    "lateDays" INTEGER NOT NULL DEFAULT 0,
    "lateFeeDeducted" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "depositRefunded" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "reminderSent" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookRental_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "BookRental_ownerId_idx" ON "BookRental"("ownerId");
CREATE INDEX IF NOT EXISTS "BookRental_renterId_idx" ON "BookRental"("renterId");
CREATE INDEX IF NOT EXISTS "BookRental_status_idx" ON "BookRental"("status");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "BookRental" ADD CONSTRAINT "BookRental_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "BookRental" ADD CONSTRAINT "BookRental_renterId_fkey" FOREIGN KEY ("renterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
