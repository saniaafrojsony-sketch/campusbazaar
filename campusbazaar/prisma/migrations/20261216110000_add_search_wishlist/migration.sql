-- Feature 2: Book pickup/reservation fields, student wishlist rules, and Campus Need Board.

ALTER TABLE "BookListing" ADD COLUMN "pickupPoint" TEXT;
ALTER TABLE "BookListing" ADD COLUMN "reservedById" INTEGER;
ALTER TABLE "BookListing" ADD COLUMN "handoverCode" TEXT;

CREATE TABLE "WishlistItem" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "keyword" TEXT NOT NULL DEFAULT '',
    "courseCode" TEXT,
    "maxPrice" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WishlistItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "NeedRequest" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "courseCode" TEXT,
    "maxBudget" DOUBLE PRECISION,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NeedRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "NeedReply" (
    "id" SERIAL NOT NULL,
    "needRequestId" INTEGER NOT NULL,
    "responderId" INTEGER NOT NULL,
    "message" TEXT NOT NULL,
    "offeredPrice" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NeedReply_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "WishlistItem_userId_idx" ON "WishlistItem"("userId");
CREATE INDEX "NeedRequest_userId_idx" ON "NeedRequest"("userId");
CREATE INDEX "NeedRequest_status_idx" ON "NeedRequest"("status");
CREATE INDEX "NeedReply_needRequestId_idx" ON "NeedReply"("needRequestId");

ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NeedRequest" ADD CONSTRAINT "NeedRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NeedReply" ADD CONSTRAINT "NeedReply_needRequestId_fkey" FOREIGN KEY ("needRequestId") REFERENCES "NeedRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NeedReply" ADD CONSTRAINT "NeedReply_responderId_fkey" FOREIGN KEY ("responderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
