-- Seller ratings, trust scores, admin alert settings, fair booking calendar
-- and the book rental table used by rental ratings.

-- AlterTable: seller trust fields + club representative approval on User
ALTER TABLE "User"
ADD COLUMN "trustScore" DOUBLE PRECISION NOT NULL DEFAULT 100,
ADD COLUMN "averageRating" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "ratingCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "trustAlertSentAt" TIMESTAMP(3),
ADD COLUMN "trustUpdatedAt" TIMESTAMP(3),
ADD COLUMN "clubName" TEXT,
ADD COLUMN "clubRepApproved" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable: admin-set trust weights and alert threshold
ALTER TABLE "PlatformSetting"
ADD COLUMN "trustWeightRating" DOUBLE PRECISION NOT NULL DEFAULT 60,
ADD COLUMN "trustWeightCompleted" DOUBLE PRECISION NOT NULL DEFAULT 20,
ADD COLUMN "trustWeightReports" DOUBLE PRECISION NOT NULL DEFAULT 10,
ADD COLUMN "trustWeightMissed" DOUBLE PRECISION NOT NULL DEFAULT 10,
ADD COLUMN "trustCompletedTarget" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN "trustAlertThreshold" DOUBLE PRECISION NOT NULL DEFAULT 60;

-- CreateTable: fairs with date, location, stall count and per-club limit
CREATE TABLE "Fair" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "location" TEXT NOT NULL,
    "totalStalls" INTEGER NOT NULL,
    "perClubLimit" INTEGER NOT NULL,
    "createdById" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Fair_pkey" PRIMARY KEY ("id")
);

-- CreateTable: club representative stall applications
CREATE TABLE "StallApplication" (
    "id" SERIAL NOT NULL,
    "fairId" INTEGER NOT NULL,
    "clubName" TEXT NOT NULL,
    "repId" INTEGER NOT NULL,
    "requestedStalls" INTEGER NOT NULL DEFAULT 1,
    "priorStalls" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "decisionNote" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StallApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable: one rating per completed transaction
CREATE TABLE "Rating" (
    "id" SERIAL NOT NULL,
    "raterId" INTEGER NOT NULL,
    "sellerId" INTEGER NOT NULL,
    "orderType" TEXT NOT NULL DEFAULT 'FOOD',
    "orderId" INTEGER NOT NULL,
    "stars" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Rating_pkey" PRIMARY KEY ("id")
);

-- CreateTable: book rental offers and returns
CREATE TABLE "BookRental" (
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

-- AlterTable: connect existing live stalls to fairs and applications
ALTER TABLE "FairStall"
ADD COLUMN "fairId" INTEGER,
ADD COLUMN "applicationId" INTEGER;

-- Indexes
CREATE INDEX "Fair_date_idx" ON "Fair"("date");
CREATE INDEX "Fair_createdById_idx" ON "Fair"("createdById");

CREATE UNIQUE INDEX "StallApplication_fairId_repId_key" ON "StallApplication"("fairId", "repId");
CREATE INDEX "StallApplication_fairId_status_idx" ON "StallApplication"("fairId", "status");
CREATE INDEX "StallApplication_repId_idx" ON "StallApplication"("repId");
CREATE INDEX "StallApplication_clubName_idx" ON "StallApplication"("clubName");

CREATE UNIQUE INDEX "Rating_orderType_orderId_key" ON "Rating"("orderType", "orderId");
CREATE INDEX "Rating_sellerId_idx" ON "Rating"("sellerId");
CREATE INDEX "Rating_raterId_idx" ON "Rating"("raterId");

CREATE INDEX "BookRental_ownerId_idx" ON "BookRental"("ownerId");
CREATE INDEX "BookRental_renterId_idx" ON "BookRental"("renterId");
CREATE INDEX "BookRental_status_idx" ON "BookRental"("status");

CREATE INDEX "FairStall_fairId_idx" ON "FairStall"("fairId");
CREATE INDEX "FairStall_applicationId_idx" ON "FairStall"("applicationId");

-- Foreign keys
ALTER TABLE "Fair"
ADD CONSTRAINT "Fair_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StallApplication"
ADD CONSTRAINT "StallApplication_fairId_fkey"
FOREIGN KEY ("fairId") REFERENCES "Fair"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StallApplication"
ADD CONSTRAINT "StallApplication_repId_fkey"
FOREIGN KEY ("repId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Rating"
ADD CONSTRAINT "Rating_raterId_fkey"
FOREIGN KEY ("raterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Rating"
ADD CONSTRAINT "Rating_sellerId_fkey"
FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "BookRental"
ADD CONSTRAINT "BookRental_ownerId_fkey"
FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "BookRental"
ADD CONSTRAINT "BookRental_renterId_fkey"
FOREIGN KEY ("renterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FairStall"
ADD CONSTRAINT "FairStall_fairId_fkey"
FOREIGN KEY ("fairId") REFERENCES "Fair"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FairStall"
ADD CONSTRAINT "FairStall_applicationId_fkey"
FOREIGN KEY ("applicationId") REFERENCES "StallApplication"("id") ON DELETE SET NULL ON UPDATE CASCADE;
