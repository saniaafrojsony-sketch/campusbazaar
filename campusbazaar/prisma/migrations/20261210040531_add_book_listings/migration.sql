-- CreateTable
CREATE TABLE "BookListing" (
    "id" SERIAL NOT NULL,
    "sellerId" INTEGER NOT NULL,
    "itemType" TEXT NOT NULL DEFAULT 'BOOK',
    "title" TEXT NOT NULL,
    "photoUrl" TEXT,
    "courseCode" TEXT,
    "condition" TEXT NOT NULL,
    "originalPrice" DOUBLE PRECISION NOT NULL,
    "suggestedPrice" DOUBLE PRECISION NOT NULL,
    "askingPrice" DOUBLE PRECISION NOT NULL,
    "currentPrice" DOUBLE PRECISION NOT NULL,
    "floorPrice" DOUBLE PRECISION NOT NULL,
    "weeklyDropPercent" DOUBLE PRECISION NOT NULL DEFAULT 10,
    "nextPriceDropAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookListing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceChange" (
    "id" SERIAL NOT NULL,
    "bookListingId" INTEGER NOT NULL,
    "oldPrice" DOUBLE PRECISION NOT NULL,
    "newPrice" DOUBLE PRECISION NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BookListing_sellerId_idx" ON "BookListing"("sellerId");

-- CreateIndex
CREATE INDEX "BookListing_courseCode_idx" ON "BookListing"("courseCode");

-- CreateIndex
CREATE INDEX "BookListing_status_idx" ON "BookListing"("status");

-- CreateIndex
CREATE INDEX "PriceChange_bookListingId_idx" ON "PriceChange"("bookListingId");

-- AddForeignKey
ALTER TABLE "BookListing" ADD CONSTRAINT "BookListing_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceChange" ADD CONSTRAINT "PriceChange_bookListingId_fkey" FOREIGN KEY ("bookListingId") REFERENCES "BookListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
